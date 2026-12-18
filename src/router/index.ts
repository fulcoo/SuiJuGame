import { createRouter, createWebHashHistory } from 'vue-router';
import LobbyView from '@/views/lobby/LobbyView.vue';
import RoomView from '@/views/room/RoomView.vue';
import SettingsView from '@/views/settings/SettingsView.vue';

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'lobby',
      component: LobbyView
    },
    {
      path: '/room/:roomId',
      name: 'room',
      component: RoomView
    },
    {
      path: '/play/:gameId',
      name: 'play',
      component: () => import('@/views/room/GamePlayShellView.vue')
    },
    {
      path: '/join',
      name: 'join',
      component: LobbyView
    },
    {
      path: '/settings',
      name: 'settings',
      component: SettingsView
    }
  ]
});
