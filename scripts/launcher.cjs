// Local Windows launcher. This instance has a private data directory and never uses
// the credentials, configuration or service of another MySQL installation.
const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const crypto = require('node:crypto')
const { spawn, spawnSync, execFileSync } = require('node:child_process')
const { setTimeout: wait } = require('node:timers/promises')
const root = path.resolve(__dirname, '..')
const dir = path.join(root, '.runtime')
const jar = path.join(root, 'output', 'zhiji.jar')
const local = (name) => path.join(dir, name)
const dbPort = 13387
const webPort = 18863
const host = '127.0.0.1'
const address = 'http://' + host + ':' + webPort
const action = process.argv[2] || 'start'
const env = { ...process.env }
for (const key of ['MYSQL_PWD', 'MYSQL_HOME', 'MYSQL_TCP_PORT', 'MYSQL_TEST_LOGIN_FILE', 'MYSQL_UNIX_PORT'])
  delete env[key]
const opts = { cwd: dir, env, windowsHide: true, encoding: 'utf8' }
function where(name) {
  const out = spawnSync('where.exe', [name], { ...opts, encoding: 'utf8' })
  const list = (out.stdout || '').split(/\r?\n/).filter((v) => v && fs.existsSync(v))
  if (!list.length) throw Error('未在 PATH 中找到 ' + name)
  return list[0]
}
function alive(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port })
    function finish(open) {
      socket.destroy()
      resolve(open)
    }
    socket.setTimeout(1000, () => finish(false))
    socket.once('error', () => finish(false))
    socket.once('connect', () => finish(true))
  })
}
function daemon(exe, args, filename, extra = {}) {
  const log = fs.openSync(local(filename + '.log'), 'a')
  const child = spawn(exe, args, {
    ...opts,
    env: { ...env, ...extra },
    detached: true,
    stdio: ['ignore', log, log],
  })
  fs.closeSync(log)
  if (!child.pid) throw Error('进程未能启动，请检查 ' + filename + '.log')
  fs.writeFileSync(local(filename + '.process'), String(child.pid))
  child.unref()
  return child
}
function owns(processName, match) {
  const pid = Number(fs.readFileSync(local(processName + '.process'), 'utf8'))
  if (!Number.isSafeInteger(pid) || pid < 1) return false
  const cmd = execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      '[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); (Get-CimInstance Win32_Process -Filter "ProcessId=' +
        pid +
        '").CommandLine',
    ],
    opts,
  )
  return cmd.includes(match) ? pid : false
}
async function poll(test, n, err) {
  for (let i = 0; i < n; i++) {
    if (await test()) return
    await wait(500)
  }
  throw Error(err)
}
function random() {
  return crypto.randomBytes(32).toString('hex')
}
function configuration() {
  const location = local('config.json')
  if (!fs.existsSync(location)) {
    if (fs.existsSync(local('data/mysql')))
      throw Error('配置文件缺失，已保护原数据库。请先恢复 .runtime/config.json。')
    fs.writeFileSync(location, JSON.stringify({ db: random(), admin: random(), jwt: random() }), {
      flag: 'wx',
      mode: 0o600,
    })
  }
  const config = JSON.parse(fs.readFileSync(location, 'utf8'))
  if (
    ![config.admin, config.db, config.jwt].every((k) => typeof k === 'string' && /^[a-f0-9]{64}$/.test(k))
  )
    throw Error('本地配置无效')
  return config
}
function database(config) {
  const exe = where('mysqld.exe')
  const base = path.dirname(path.dirname(exe))
  const common = [
    '--no-defaults',
    '--basedir=' + base,
    '--datadir=' + local('data'),
    '--console',
    '--innodb-buffer-pool-size=64M',
    '--innodb-redo-log-capacity=32M',
  ]
  const connect = [
    '--no-defaults',
    '--protocol=TCP',
    '--host=' + host,
    '--port=' + dbPort,
    '--connect-timeout=3',
  ]
  const sql = path.join(base, 'bin', 'mysql.exe')
  const admin = path.join(base, 'bin', 'mysqladmin.exe')
  function query(stmt) {
    return spawnSync(sql, [...connect, '--user=zhiji', '--database=zhiji', '-NB', '-e', stmt], {
      ...opts,
      env: { ...env, MYSQL_PWD: config.db },
    })
  }
  function check() {
    const r = query('SELECT DATABASE()')
    return r.status === 0 && r.stdout.trim() === 'zhiji'
  }
  async function boot() {
    if (await alive(dbPort)) {
      if (
        !fs.existsSync(local('mysql.process')) ||
        !owns('mysql', '--datadir=' + local('data')) ||
        !check()
      ) {
        throw Error('端口 ' + dbPort + ' 已被其他实例占用。未对其做任何更改。')
      }
      return
    }
    const first = !fs.existsSync(local('ready-v2'))
    if (!fs.existsSync(local('data/mysql'))) {
      if (!first) throw Error('数据库目录不完整，已停止启动。')
      console.log('正在初始化独立的 MySQL 8 数据目录…')
      const log = fs.openSync(local('init.log'), 'a')
      const result = spawnSync(exe, [...common, '--initialize-insecure'], {
        ...opts,
        stdio: ['ignore', log, log],
        timeout: 120000,
      })
      fs.closeSync(log)
      if (result.status !== 0) throw Error('初始化数据库失败，详见 .runtime/init.log')
    }
    const init = local('bootstrap.sql')
    if (first) {
      fs.writeFileSync(
        init,
        [
          "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + config.admin + "';",
          "CREATE USER IF NOT EXISTS 'zhiji_shutdown'@'127.0.0.1' IDENTIFIED BY '" +
            crypto.createHmac('sha256', config.admin).update('shutdown').digest('hex') +
            "';",
          "GRANT SHUTDOWN ON *.* TO 'zhiji_shutdown'@'127.0.0.1';",
          'CREATE DATABASE IF NOT EXISTS zhiji CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;',
          "CREATE USER IF NOT EXISTS 'zhiji'@'127.0.0.1' IDENTIFIED BY '" + config.db + "';",
          "GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES, INDEX, ALTER ON zhiji.* TO 'zhiji'@'127.0.0.1';",
        ].join('\n') + '\n',
        { mode: 0o600 },
      )
    }
    const proc = daemon(
      exe,
      [
        ...common.filter((t) => t !== '--console'),
        '--no-monitor',
        '--log-error=' + local('db.log'),
        '--port=' + dbPort,
        '--bind-address=' + host,
        '--mysqlx=OFF',
        '--skip-log-bin',
        '--skip-name-resolve',
        '--local-infile=0',
        '--secure-file-priv=NULL',
        '--max-connections=25',
        '--pid-file=' + local('mysql.pid'),
        ...(first ? ['--init-file=' + init] : []),
      ],
      'mysql',
    )
    await poll(
      async () => {
        if (proc.exitCode !== null)
          throw Error('MySQL 启动失败 (' + proc.exitCode + ')，详见 .runtime/mysql.log')
        return (await alive(dbPort)) && check()
      },
      100,
      'MySQL 未就绪，详见 .runtime/mysql.log',
    )
    if (first) {
      fs.writeFileSync(local('ready-v2'), '1')
      fs.unlinkSync(init)
    }
  }
  async function shutdown() {
    if (!(await alive(dbPort))) return
    if (!owns('mysql', '--datadir=' + local('data')) || !check())
      throw Error('未能核实项目数据库，已取消停止。')
    const res = spawnSync(admin, [...connect, '--user=zhiji_shutdown', 'shutdown'], {
      ...opts,
      env: {
        ...env,
        MYSQL_PWD: crypto.createHmac('sha256', config.admin).update('shutdown').digest('hex'),
      },
      timeout: 30000,
    })
    if (res.status !== 0) throw Error('未能正常停止数据库，请查看 .runtime/mysql.log')
    await poll(async () => !(await alive(dbPort)), 30, '正在关闭数据库')
  }
  return { boot, shutdown }
}
async function main() {
  fs.mkdirSync(dir, { recursive: true })
  const config = configuration()
  const db = database(config)
  if (action === 'stop' || action === 'stop-app') {
    if (await alive(webPort)) {
      const pid = owns('app', jar)
      if (!pid) throw Error('无法核实服务进程，停止操作已取消。')
      process.kill(pid, 'SIGTERM')
      await poll(async () => !(await alive(webPort)), 30, '服务未能关闭')
    }
    if (action === 'stop') await db.shutdown()
    console.log('已停止枝记。')
    return
  }
  if (action !== 'db' && !fs.existsSync(jar)) throw Error('未找到 output/zhiji.jar，请先运行构建脚本。')
  await db.boot()
  if (action === 'db') {
    console.log('项目 MySQL 已就绪。')
    return
  }
  console.log('正在启动枝记…')
  let app
  if (await alive(webPort)) {
    if (!fs.existsSync(local('app.process')) || !owns('app', jar)) throw Error('枝记端口已被其他服务占用。')
  } else {
    const java =
      [process.env.ZHIJI_JAVA, 'D:/IntelliJ IDEA 2025.1.3/jbr/bin/java.exe'].find(
        (p) => p && fs.existsSync(p),
      ) || where('java.exe')
    app = daemon(
      java,
      [
        '-Dfile.encoding=UTF-8',
        '-Xms64m',
        '-Xmx384m',
        '-jar',
        jar,
        '--server.address=' + host,
        '--server.port=' + webPort,
      ],
      'app',
      {
        ZHIJI_DB_URL:
          'jdbc:mysql://' +
          host +
          ':' +
          dbPort +
          '/zhiji?useUnicode=true&characterEncoding=UTF-8&connectionTimeZone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true',
        ZHIJI_DB_USER: 'zhiji',
        ZHIJI_DB_PASSWORD: config.db,
        ZHIJI_JWT_SECRET: config.jwt,
      },
    )
  }
  await poll(
    async () => {
      if (app && app.exitCode !== null) throw Error('应用未启动，请检查 .runtime/app.log')
      try {
        const r = await fetch(address + '/', { signal: AbortSignal.timeout(2200) })
        return r.ok && (await r.text()).includes('枝记')
      } catch {
        return false
      }
    },
    150,
    '启动超时，请查看 .runtime/app.log',
  )
  console.log('枝记已就绪 ' + address)
  if (action === 'open')
    spawn('explorer.exe', [address], { windowsHide: true, detached: true, stdio: 'ignore' }).unref()
}
main().catch((err) => {
  console.error(err.message)
  process.exitCode = 1
})
