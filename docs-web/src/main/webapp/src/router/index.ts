import { createRouter, createWebHashHistory, type RouteLocationRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

export interface RouteAuthMeta {
  public?: boolean
  requiresAdmin?: boolean
  requiresTagManager?: boolean
  requiresWorkflowManager?: boolean
}

export interface GuardAuthState {
  isAnonymous: boolean
  isAdmin: boolean
  canManageTags: boolean
  canManageWorkflows: boolean
  serverUnavailable?: boolean
}

/**
 * Pure navigation-guard decision helper (unit-tested in router.spec.ts).
 */
export function resolveNavGuard(
  meta: RouteAuthMeta,
  auth: GuardAuthState,
): RouteLocationRaw | null {
  if (!meta.public && (auth.serverUnavailable || auth.isAnonymous)) {
    return { name: 'login' }
  }
  if (meta.requiresAdmin && !auth.isAdmin) {
    return { name: 'tagadmin' }
  }
  if (meta.requiresTagManager && !auth.canManageTags) {
    return { name: 'tagadmin' }
  }
  if (meta.requiresWorkflowManager && !auth.canManageWorkflows) {
    return { name: 'workflow' }
  }
  return null
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/password-reset/:key',
      name: 'password-reset',
      component: () => import('@/views/PasswordResetView.vue'),
      props: (route) => ({ resetKey: String(route.params.key || '') }),
      meta: { public: true },
    },
    {
      path: '/passwordreset/:key',
      redirect: (to) => ({ name: 'password-reset', params: { key: to.params.key } }),
    },
    {
      path: '/share/:documentId/:shareId',
      name: 'share',
      component: () => import('@/views/PhasePlaceholderView.vue'),
      props: { moduleKey: 'share', phase: 'Phase 1' },
      meta: { public: true },
    },
    {
      path: '/',
      component: () => import('@/views/AppLayout.vue'),
      children: [
        {
          path: '',
          redirect: { name: 'tagadmin' },
        },
        {
          path: 'tag',
          redirect: { name: 'tagadmin' },
        },
        {
          path: 'tagadmin',
          name: 'tagadmin',
          component: () => import('@/views/PhasePlaceholderView.vue'),
          props: { moduleKey: 'index.nav_tag_management', phase: 'Phase 2' },
        },
        {
          path: 'document',
          name: 'document',
          component: () => import('@/views/PhasePlaceholderView.vue'),
          props: { moduleKey: 'index.nav_documents', phase: 'Phase 1' },
        },
        {
          path: 'document/trash',
          name: 'trash',
          component: () => import('@/views/PhasePlaceholderView.vue'),
          props: { moduleKey: 'index.nav_trash', phase: 'Phase 1' },
        },
        {
          path: 'workflow',
          name: 'workflow',
          component: () => import('@/views/PhasePlaceholderView.vue'),
          props: { moduleKey: 'index.nav_workflow', phase: 'Phase 5' },
        },
        {
          path: 'workflow/manage',
          name: 'workflow-manage',
          component: () => import('@/views/PhasePlaceholderView.vue'),
          props: { moduleKey: 'settings.workflow.title', phase: 'Phase 5' },
          meta: { requiresWorkflowManager: true },
        },
        {
          path: 'settings/workflow',
          redirect: { name: 'workflow-manage' },
        },
        {
          path: 'user',
          name: 'user',
          component: () => import('@/views/PhasePlaceholderView.vue'),
          props: { moduleKey: 'index.nav_users_groups', phase: 'Phase 3' },
        },
        {
          path: 'plugin/:id',
          name: 'plugin',
          component: () => import('@/views/PluginView.vue'),
          props: true,
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/views/PhasePlaceholderView.vue'),
          props: { moduleKey: 'index.nav_settings', phase: 'Phase 4' },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { public: true },
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  if (!auth.initialized) {
    await auth.refreshUser()
  }
  const decision = resolveNavGuard(to.meta as RouteAuthMeta, {
    isAnonymous: auth.isAnonymous,
    isAdmin: auth.isAdmin,
    canManageTags: auth.canManageTags,
    canManageWorkflows: auth.canManageWorkflows,
    serverUnavailable: auth.serverUnavailable,
  })
  if (decision) return decision
  if (to.name === 'login' && auth.isAuthenticated) {
    return { name: 'tagadmin' }
  }
  return true
})

export default router
