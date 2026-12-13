import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHashHistory } from 'vue-router'
import 'element-plus/theme-chalk/base.css'
import 'element-plus/theme-chalk/el-input.css'
import './style.css'
import './account.css'
import App from './App.vue'
import Workspace from './Workspace.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/today', name: 'day', component: Workspace },
    { path: '/tree', name: 'tree', component: Workspace },
    { path: '/review', name: 'review', component: Workspace },
    { path: '/:pathMatch(.*)*', redirect: '/today' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
createApp(App).use(createPinia()).use(router).mount('#root')
