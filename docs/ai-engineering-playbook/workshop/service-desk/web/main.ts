/** 前端入口只安装根组件与全局视觉规范。 */
import { createApp } from 'vue';
import App from './App.vue';
import './style.css';
createApp(App).mount('#app');
