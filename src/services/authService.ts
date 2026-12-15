import { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { sanitizeUserError } from '../lib/errorSanitizer';
import { runtimeEnv } from '../lib/runtimeEnv';
import { isSupabaseConfigured, requireSupabase, supabase } from '../lib/supabaseClient';
import {
  AuditLogEntry,
  AuthUserSummary,
  ClientPortalAccount,
  CrmUserRole,
  Organization,
  OrganizationInvitation,
  TeamMember,
} from '../types/crm';
import { errorLogger } from './errorLogger';
import { loginRateLimiter } from './loginRateLimiter';

function mapUserSummary(user: User | null): AuthUserSummary | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  return {
    id: user.id,
    email: user.email ?? '',
    emailConfirmed: Boolean(user.email_confirmed_at),
    fullName: typeof meta.full_name === 'string' ? meta.full_name : undefined,
  };
}

function mapOrganizationRow(row: Record<string, unknown>): Organization {
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    sector: String(row.sector ?? 'Services B2B'),
    city: String(row.city ?? 'Paris'),
  };
}

function mapTeamMemberRow(row: Record<string, unknown>): TeamMember {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    userId: row.user_id ? String(row.user_id) : undefined,
    name: String(row.name),
    role: String(row.role),
    email: String(row.email),
    crmRole: row.crm_role === 'Admin' ? 'Admin' : 'Utilisateur',
  };
}

function mapInvitationRow(row: Record<string, unknown>): OrganizationInvitation {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    email: String(row.email),
    roleTitle: String(row.role_title),
    crmRole: row.crm_role === 'Admin' ? 'Admin' : 'Utilisateur',
    token: String(row.token),
    status: row.status as OrganizationInvitation['status'],
    invitedByUserId: row.invited_by_user_id ? String(row.invited_by_user_id) : undefined,
    createdAt: String(row.created_at ?? '').slice(0, 10),
    expiresAt: String(row.expires_at ?? '').slice(0, 10),
    acceptedAt: row.accepted_at ? String(row.accepted_at).slice(0, 10) : undefined,
  };
}

function mapAuditRow(row: Record<string, unknown>): AuditLogEntry {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    actorUserId: row.actor_user_id ? String(row.actor_user_id) : undefined,
    actorEmail: row.actor_email ? String(row.actor_email) : undefined,
    action: String(row.action),
    entityType: String(row.entity_type),
    entityId: row.entity_id ? String(row.entity_id) : undefined,
    metadata:
      row.metadata && typeof row.metadata === 'object'
        ? (row.metadata as Record<string, unknown>)
        : {},
    createdAt: String(row.created_at ?? ''),
  };
}

function mapPortalAccountRow(row: Record<string, unknown>): ClientPortalAccount {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    portalUserId: row.portal_user_id ? String(row.portal_user_id) : undefined,
    scope: row.scope === 'B2B' ? 'B2B' : 'B2C',
    companyId: row.company_id ? String(row.company_id) : undefined,
    contactId: row.contact_id ? String(row.contact_id) : undefined,
    individualId: row.individual_id ? String(row.individual_id) : undefined,
    displayName: String(row.display_name),
    email: String(row.email),
    accessStatus: row.access_status as ClientPortalAccount['accessStatus'],
    validatedAt: row.validated_at ? String(row.validated_at).slice(0, 10) : undefined,
    validatedByMemberId: row.validated_by_member_id
      ? String(row.validated_by_member_id)
      : undefined,
  };
}

export const authService = {
  isConfigured(): boolean {
    return isSupabaseConfigured;
  },

  async getSession(): Promise<{ session: Session | null; user: AuthUserSummary | null }> {
    if (!supabase) return { session: null, user: null };
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error(error.message);
    return {
      session: data.session,
      user: mapUserSummary(data.session?.user ?? null),
    };
  },

  onAuthStateChange(
    callback: (event: AuthChangeEvent, user: AuthUserSummary | null) => void
  ): () => void {
    if (!supabase) return () => undefined;
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      callback(event, mapUserSummary(session?.user ?? null));
    });
    return () => data.subscription.unsubscribe();
  },

  async signUp(params: {
    email: string;
    password: string;
    fullName: string;
  }): Promise<{ user: AuthUserSummary | null; needsEmailConfirmation: boolean }> {
    const client = requireSupabase();
    const redirectTo = runtimeEnv.getAuthRedirectUrl('/');

    const { data, error } = await client.auth.signUp({
      email: params.email.trim(),
      password: params.password,
      options: {
        data: { full_name: params.fullName.trim() },
        emailRedirectTo: redirectTo,
      },
    });
    if (error) {
      const sanitized = sanitizeUserError(error, 'Impossible de créer le compte.');
      errorLogger.captureError({
        severity: 'warning',
        source: 'auth-signup',
        error,
        message: sanitized.message,
      });
      throw new Error(sanitized.message);
    }
    return {
      user: mapUserSummary(data.user ?? null),
      needsEmailConfirmation: !data.session,
    };
  },

  async signInWithPassword(params: {
    email: string;
    password: string;
  }): Promise<AuthUserSummary> {
    const client = requireSupabase();
    const cleanEmail = params.email.trim();

    const allowance = loginRateLimiter.checkAllowance(cleanEmail);
    if (!allowance.allowed) {
      errorLogger.captureError({
        severity: 'warning',
        source: 'auth-rate-limit',
        message: allowance.message ?? 'Trop de tentatives de connexion.',
      });
      throw new Error(
        allowance.message ??
          'Trop de tentatives de connexion. Veuillez patienter avant de réessayer.'
      );
    }

    // Tente d'abord le proxy Edge Cloudflare (/api/auth/login) s'il est actif
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      try {
        const edgeRes = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password: params.password }),
        });
        const contentType = edgeRes.headers.get('content-type') ?? '';
        if (contentType.includes('application/json') && edgeRes.status !== 503) {
          const payload = (await edgeRes.json()) as Record<string, unknown>;
          if (!edgeRes.ok) {
            const retrySec =
              typeof payload.retryAfterSeconds === 'number'
                ? payload.retryAfterSeconds
                : undefined;
            const decision = loginRateLimiter.recordFailure(cleanEmail, retrySec);
            const msg =
              !decision.allowed && decision.message
                ? decision.message
                : String(payload.error ?? 'Adresse e-mail ou mot de passe invalide.');
            errorLogger.captureError({
              severity: edgeRes.status === 429 ? 'warning' : 'info',
              source: 'edge-auth-login',
              message: msg,
            });
            throw new Error(msg);
          }

          const accessToken = String(payload.access_token ?? '');
          const refreshToken = String(payload.refresh_token ?? '');
          if (accessToken && refreshToken) {
            const { data: sessionData, error: sessionErr } =
              await client.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });
            if (sessionErr) {
              throw new Error(sanitizeUserError(sessionErr).message);
            }
            loginRateLimiter.recordSuccess(cleanEmail);
            const summary = mapUserSummary(sessionData.user ?? null);
            if (!summary) {
              throw new Error('Connexion impossible : utilisateur introuvable.');
            }
            return summary;
          }
        }
      } catch (err) {
        if (err instanceof Error && !err.message.includes('Failed to fetch')) {
          throw err;
        }
      }
    }

    // Repli transparent vers Supabase Auth direct (mode aperçu local Vite sans Functions)
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password: params.password,
    });
    if (error) {
      const decision = loginRateLimiter.recordFailure(cleanEmail);
      const sanitized = sanitizeUserError(
        error,
        'Adresse e-mail ou mot de passe invalide.'
      );
      const finalMsg =
        !decision.allowed && decision.message ? decision.message : sanitized.message;
      errorLogger.captureError({
        severity: !decision.allowed ? 'warning' : 'info',
        source: 'auth-signin',
        error,
        message: finalMsg,
      });
      throw new Error(finalMsg);
    }

    loginRateLimiter.recordSuccess(cleanEmail);
    const summary = mapUserSummary(data.user);
    if (!summary) {
      throw new Error('Connexion impossible : utilisateur introuvable.');
    }
    return summary;
  },

  async resendConfirmationEmail(email: string): Promise<void> {
    const client = requireSupabase();
    const redirectTo = runtimeEnv.getAuthRedirectUrl('/');
    const { error } = await client.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: redirectTo },
    });
    if (error) {
      const sanitized = sanitizeUserError(error, 'Impossible de renvoyer l’e-mail.');
      errorLogger.captureError({
        severity: 'warning',
        source: 'auth-resend',
        error,
        message: sanitized.message,
      });
      throw new Error(sanitized.message);
    }
  },

  async resetPasswordForEmail(email: string): Promise<void> {
    const client = requireSupabase();
    const redirectTo = runtimeEnv.getAuthRedirectUrl('/#/reset-password');
    const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo,
    });
    if (error) {
      const sanitized = sanitizeUserError(error, 'Impossible d’envoyer le lien.');
      errorLogger.captureError({
        severity: 'warning',
        source: 'auth-reset',
        error,
        message: sanitized.message,
      });
      throw new Error(sanitized.message);
    }
  },

  async updatePassword(newPassword: string): Promise<void> {
    const client = requireSupabase();
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      const sanitized = sanitizeUserError(error, 'Mise à jour impossible.');
      errorLogger.captureError({
        severity: 'warning',
        source: 'auth-update-password',
        error,
        message: sanitized.message,
      });
      throw new Error(sanitized.message);
    }
  },

  async signOut(): Promise<void> {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(sanitizeUserError(error).message);
  },

  async createOrganization(params: {
    name: string;
    slug?: string;
    sector?: string;
    city?: string;
    ownerName?: string;
  }): Promise<Organization> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('create_organization_with_admin', {
      p_name: params.name,
      p_slug: params.slug ?? '',
      p_sector: params.sector ?? 'Services B2B',
      p_city: params.city ?? 'Paris',
      p_owner_name: params.ownerName ?? null,
    });
    if (error) {
      const sanitized = sanitizeUserError(error, 'Création de l’organisation impossible.');
      errorLogger.captureError({
        severity: 'error',
        source: 'create-organization',
        error,
        message: sanitized.message,
      });
      throw new Error(sanitized.message);
    }
    return mapOrganizationRow(data as Record<string, unknown>);
  },

  async listInvitations(organizationId: string): Promise<OrganizationInvitation[]> {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('organization_invitations')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });
    if (error) throw new Error(sanitizeUserError(error).message);
    return (data ?? []).map((r) => mapInvitationRow(r as Record<string, unknown>));
  },

  async createInvitation(params: {
    organizationId: string;
    email: string;
    roleTitle: string;
    crmRole: CrmUserRole;
  }): Promise<OrganizationInvitation> {
    const client = requireSupabase();
    const { data: userData } = await client.auth.getUser();
    const { data, error } = await client
      .from('organization_invitations')
      .insert({
        organization_id: params.organizationId,
        email: params.email.trim().toLowerCase(),
        role_title: params.roleTitle.trim() || 'Collaborateur',
        crm_role: params.crmRole,
        invited_by_user_id: userData.user?.id ?? null,
      })
      .select('*')
      .single();
    if (error) throw new Error(sanitizeUserError(error).message);
    return mapInvitationRow(data as Record<string, unknown>);
  },

  async revokeInvitation(organizationId: string, invitationId: string): Promise<void> {
    const client = requireSupabase();
    const { error } = await client
      .from('organization_invitations')
      .update({ status: 'Révoquée' })
      .eq('organization_id', organizationId)
      .eq('id', invitationId);
    if (error) throw new Error(sanitizeUserError(error).message);
  },

  async acceptInvitation(token: string): Promise<TeamMember> {
    const client = requireSupabase();
    const { data, error } = await client.rpc('accept_organization_invitation', {
      p_token: token.trim(),
    });
    if (error) {
      const sanitized = sanitizeUserError(error, 'Invitation invalide ou expirée.');
      throw new Error(sanitized.message);
    }
    return mapTeamMemberRow(data as Record<string, unknown>);
  },

  async listAuditLogs(organizationId: string, limit = 50): Promise<AuditLogEntry[]> {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) {
      // Les utilisateurs non-admin n'ont pas accès en lecture aux journaux d'audit via RLS
      if (error.code === '42501') return [];
      throw new Error(error.message);
    }
    return (data ?? []).map((r) => mapAuditRow(r as Record<string, unknown>));
  },

  async claimAndListClientPortalAccounts(): Promise<ClientPortalAccount[]> {
    if (!supabase) return [];
    const { data, error } = await supabase.rpc('claim_client_portal_accounts');
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: unknown) =>
      mapPortalAccountRow(r as Record<string, unknown>)
    );
  },
};
