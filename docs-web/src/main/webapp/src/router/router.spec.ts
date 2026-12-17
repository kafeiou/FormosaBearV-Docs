import { describe, expect, it } from 'vitest'
import { resolveNavGuard } from './index'

describe('resolveNavGuard', () => {
  const anon = {
    isAnonymous: true,
    isAdmin: false,
    canManageTags: false,
    canManageWorkflows: false,
  }
  const regularUser = {
    isAnonymous: false,
    isAdmin: false,
    canManageTags: false,
    canManageWorkflows: false,
  }
  const tagEditor = {
    isAnonymous: false,
    isAdmin: false,
    canManageTags: true,
    canManageWorkflows: false,
  }
  const workflowMgr = {
    isAnonymous: false,
    isAdmin: false,
    canManageTags: false,
    canManageWorkflows: true,
  }
  const admin = {
    isAnonymous: false,
    isAdmin: true,
    canManageTags: true,
    canManageWorkflows: true,
  }

  it('allows public routes for anonymous users', () => {
    expect(resolveNavGuard({ public: true }, anon)).toBeNull()
  })

  it('redirects anonymous users away from protected routes to login', () => {
    expect(resolveNavGuard({}, anon)).toEqual({ name: 'login' })
  })

  it('redirects when server is unavailable on protected routes', () => {
    expect(resolveNavGuard({}, { ...regularUser, serverUnavailable: true })).toEqual({ name: 'login' })
  })

  it('blocks non-admin from requiresAdmin routes', () => {
    expect(resolveNavGuard({ requiresAdmin: true }, regularUser)).toEqual({ name: 'tagadmin' })
    expect(resolveNavGuard({ requiresAdmin: true }, admin)).toBeNull()
  })

  it('allows tag_editor and admin on requiresTagManager routes', () => {
    expect(resolveNavGuard({ requiresTagManager: true }, regularUser)).toEqual({ name: 'tagadmin' })
    expect(resolveNavGuard({ requiresTagManager: true }, tagEditor)).toBeNull()
    expect(resolveNavGuard({ requiresTagManager: true }, admin)).toBeNull()
  })

  it('allows workflow managers and admin on requiresWorkflowManager routes', () => {
    expect(resolveNavGuard({ requiresWorkflowManager: true }, regularUser)).toEqual({ name: 'workflow' })
    expect(resolveNavGuard({ requiresWorkflowManager: true }, workflowMgr)).toBeNull()
    expect(resolveNavGuard({ requiresWorkflowManager: true }, admin)).toBeNull()
  })
})
