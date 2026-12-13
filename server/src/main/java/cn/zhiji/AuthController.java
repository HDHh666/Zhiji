package cn.zhiji;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import static cn.zhiji.ApiException.require;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final Pattern NAME = Pattern.compile("[a-zA-Z0-9_\\p{IsHan}-]{2,32}");
    private final UserMapper users;
    private final PasswordEncoder passwords;
    private final JwtEncoder encoder;
    private final String dummyHash;

    AuthController(UserMapper users, PasswordEncoder passwords, JwtEncoder encoder) {
        this.users = users;
        this.passwords = passwords;
        this.encoder = encoder;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    record Credentials(String username, String password) {
        String key() {
            require(username != null && NAME.matcher(username.strip()).matches(),
                "用户名需为 2 到 32 位中文、字母、数字、下划线或短横线。");
            require(password != null && !password.isBlank()
                && password.codePointCount(0, password.length()) >= 8
                && password.codePointCount(0, password.length()) <= 64
                && password.getBytes(StandardCharsets.UTF_8).length <= 72,
                "密码需为 8 到 64 个字符，UTF-8 编码不超过 72 字节。");
            return username.strip().toLowerCase(Locale.ROOT);
        }
    }
    record Session(String token, String username) {}

    @PostMapping("/register")
    @Transactional
    public Session register(@RequestBody Credentials values) {
        var user = new Account();
        user.loginKey = values.key();
        user.username = values.username.strip();
        user.passwordHash = passwords.encode(values.password);
        try {
            users.insert(user);
        } catch (DuplicateKeyException duplicate) {
            throw new ApiException(HttpStatus.CONFLICT, "用户名已被使用，请更换名称或直接登录。");
        }
        users.initializeJournal(user.id);
        return issue(user);
    }

    @PostMapping("/login")
    public Session login(@RequestBody Credentials values) {
        Account user = users.byName(values.key());
        boolean matches = passwords.matches(values.password, user == null ? dummyHash : user.passwordHash);
        if (user == null || !matches) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "用户名或密码不正确。");
        }
        return issue(user);
    }

    private Session issue(Account user) {
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer(SecurityConfig.ISSUER).subject(user.id.toString())
            .id(UUID.randomUUID().toString()).issuedAt(now).expiresAt(now.plus(Duration.ofHours(12))).build();
        var params = JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims);
        return new Session(encoder.encode(params).getTokenValue(), user.username);
    }
}
