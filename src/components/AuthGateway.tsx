import { FormEvent, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  Shield,
  Ticket,
  UserPlus,
} from 'lucide-react';
import { sanitizeUserError } from '../lib/errorSanitizer';
import { authService } from '../services/authService';
import { loginRateLimiter } from '../services/loginRateLimiter';
import { AuthUserSummary, Organization } from '../types/crm';
import {
  AlertBanner,
  Button,
  FormField,
  ModalDialog,
  SurfaceCard,
  inputBaseClass,
} from './ui/DesignSystem';

type AuthScreenMode =
  | 'signin'
  | 'signup'
  | 'confirm_email'
  | 'forgot_password'
  | 'update_password';

interface AuthGatewayProps {
  mode: 'auth' | 'create_org' | 'password_recovery';
  portalIntent?: boolean;
  authUser: AuthUserSummary | null;
  initialInviteToken?: string;
  onAuthenticated: () => Promise<void>;
  onOrganizationCreated: (org: Organization) => Promise<void>;
  onInvitationAccepted: (organizationId: string) => Promise<void>;
  onSwitchToPortalLogin?: () => void;
  onSwitchToInternalLogin?: () => void;
  onOpenStatusPage?: () => void;
}

export function AuthGateway({
  mode,
  portalIntent = false,
  authUser,
  initialInviteToken = '',
  onAuthenticated,
  onOrganizationCreated,
  onInvitationAccepted,
  onSwitchToPortalLogin,
  onSwitchToInternalLogin,
  onOpenStatusPage,
}: AuthGatewayProps) {
  const [screen, setScreen] = useState<AuthScreenMode>(
    mode === 'password_recovery' ? 'update_password' : 'signin'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [rateTick, setRateTick] = useState(0);

  // Create org / accept invite state when authenticated with 0 organizations
  const [orgName, setOrgName] = useState('');
  const [orgSector, setOrgSector] = useState('Services B2B');
  const [orgCity, setOrgCity] = useState('Paris');
  const [inviteToken, setInviteToken] = useState(initialInviteToken);

  const rateAllowance = loginRateLimiter.checkAllowance(email);

  useEffect(() => {
    if (rateAllowance.allowed) return;
    const timer = window.setInterval(() => {
      setRateTick((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rateAllowance.allowed, rateTick]);

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await authService.signInWithPassword({ email, password });
      await onAuthenticated();
    } catch (err) {
      setErrorMsg(sanitizeUserError(err, 'Échec de connexion.').message);
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await authService.signUp({ email, password, fullName });
      if (res.needsEmailConfirmation) {
        setScreen('confirm_email');
        setInfoMsg(
          `Un e-mail de confirmation vient d’être envoyé à ${email}. Cliquez sur le lien reçu pour activer votre compte.`
        );
      } else {
        await onAuthenticated();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Échec de l’inscription.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email.trim()) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await authService.resendConfirmationEmail(email);
      setInfoMsg(`E-mail de confirmation renvoyé à ${email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de renvoyer l’e-mail.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await authService.resetPasswordForEmail(email);
      setInfoMsg(
        `Si un compte existe pour ${email}, un lien de réinitialisation du mot de passe a été envoyé.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur d’envoi du lien.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdatePassword = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (newPassword.length < 8) {
      setErrorMsg('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    setBusy(true);
    try {
      await authService.updatePassword(newPassword);
      setInfoMsg('Mot de passe mis à jour avec succès.');
      await onAuthenticated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur de mise à jour.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateOrg = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const created = await authService.createOrganization({
        name: orgName,
        sector: orgSector,
        city: orgCity,
        ownerName: authUser?.fullName,
      });
      await onOrganizationCreated(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur création organisation.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteToken.trim()) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const member = await authService.acceptInvitation(inviteToken);
      await onInvitationAccepted(member.organizationId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invitation invalide ou expirée.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F3EF] flex flex-col justify-center px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-6">
        {/* Brand header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2.5 rounded-lg bg-[#101827] px-3.5 py-2 text-white">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#32CDBB]" />
            <span className="font-display text-base font-bold tracking-tight">ORVEX</span>
            <span className="text-[11px] text-[#A9B1BE]">
              {portalIntent ? 'Portail Client' : 'SaaS Multi-Entreprise'}
            </span>
          </div>
          <h1 className="text-xl font-bold text-[#101827]">
            {mode === 'create_org'
              ? 'Configurer votre espace organisation'
              : mode === 'password_recovery' || screen === 'update_password'
                ? 'Réinitialiser votre mot de passe'
                : portalIntent
                  ? 'Connexion au Portail Client sécurisé'
                  : screen === 'signup'
                    ? 'Créer un compte ORVEX'
                    : screen === 'confirm_email'
                      ? 'Confirmation par e-mail requise'
                      : screen === 'forgot_password'
                        ? 'Mot de passe oublié'
                        : 'Connexion à votre espace'}
          </h1>
          <p className="text-xs text-[#525D70]">
            {portalIntent
              ? 'Accès client strictement séparé du CRM interne et soumis à validation.'
              : 'Authentification Supabase & isolation des données par organisation (RLS).'}
          </p>
        </div>

        <SurfaceCard padded className="space-y-5">
          {!rateAllowance.allowed && screen === 'signin' && (
            <AlertBanner tone="warning">
              Protection anti-force brute active : réessayez dans{' '}
              <strong>{rateAllowance.retryAfterSeconds}s</strong>.
            </AlertBanner>
          )}
          {rateAllowance.allowed &&
            rateAllowance.remainingAttempts < loginRateLimiter.MAX_ATTEMPTS &&
            screen === 'signin' && (
              <AlertBanner tone="info">
                Tentatives restantes avant blocage temporaire :{' '}
                <strong>{rateAllowance.remainingAttempts}</strong> /{' '}
                {loginRateLimiter.MAX_ATTEMPTS}
              </AlertBanner>
            )}
          {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}
          {infoMsg && <AlertBanner tone="success">{infoMsg}</AlertBanner>}

          {mode === 'create_org' && authUser ? (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-[#E2E0D8] pb-3 text-xs text-[#525D70]">
                <span className="truncate">
                  Connecté : <strong className="text-[#101827]">{authUser.email}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void authService.signOut()}
                  className="inline-flex items-center gap-1 text-red-700 hover:underline shrink-0"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Déconnexion</span>
                </button>
              </div>

              <form onSubmit={handleCreateOrg} className="space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#101827]">
                  <Building2 className="h-4 w-4 text-[#0E7C70]" />
                  <span>Créer une nouvelle organisation</span>
                </div>
                <FormField label="Nom de l’entreprise / organisation" required>
                  <input
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Ex. Atelier Horizon SAS"
                    className={inputBaseClass}
                  />
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Secteur">
                    <input
                      value={orgSector}
                      onChange={(e) => setOrgSector(e.target.value)}
                      className={inputBaseClass}
                    />
                  </FormField>
                  <FormField label="Ville">
                    <input
                      value={orgCity}
                      onChange={(e) => setOrgCity(e.target.value)}
                      className={inputBaseClass}
                    />
                  </FormField>
                </div>
                <Button type="submit" variant="primary" className="w-full" disabled={busy}>
                  Créer l’organisation (rôle Admin)
                </Button>
              </form>

              <div className="border-t border-[#E2E0D8] pt-5">
                <form onSubmit={handleAcceptInvite} className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#101827]">
                    <Ticket className="h-4 w-4 text-[#0E7C70]" />
                    <span>Ou rejoindre une organisation via invitation</span>
                  </div>
                  <FormField label="Jeton d’invitation">
                    <input
                      value={inviteToken}
                      onChange={(e) => setInviteToken(e.target.value)}
                      placeholder="Collez le jeton reçu par e-mail"
                      className={`${inputBaseClass} font-mono text-xs`}
                    />
                  </FormField>
                  <Button
                    type="submit"
                    variant="outline-accent"
                    className="w-full"
                    disabled={busy || !inviteToken.trim()}
                  >
                    Accepter l’invitation
                  </Button>
                </form>
              </div>
            </div>
          ) : screen === 'update_password' ? (
            <form onSubmit={handleUpdatePassword} className="space-y-4">
              <FormField label="Nouveau mot de passe (min. 8 caractères)" required>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>
              <Button type="submit" variant="primary" className="w-full" disabled={busy}>
                <KeyRound className="h-3.5 w-3.5 text-[#32CDBB]" />
                <span>Enregistrer le nouveau mot de passe</span>
              </Button>
            </form>
          ) : screen === 'confirm_email' ? (
            <div className="space-y-4 text-sm text-[#525D70]">
              <div className="flex items-center gap-2 font-semibold text-[#101827]">
                <Mail className="h-4 w-4 text-[#0E7C70]" />
                <span>Vérifiez votre boîte de réception</span>
              </div>
              <p className="text-xs leading-relaxed">
                Votre compte a été créé. Confirmez votre adresse e-mail avant de vous
                connecter à votre organisation ou au portail client.
              </p>
              <div className="flex flex-col gap-2">
                <Button
                  type="button"
                  variant="outline-accent"
                  onClick={() => void handleResendConfirmation()}
                  disabled={busy}
                >
                  Renvoyer l’e-mail de confirmation
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setScreen('signin')}
                >
                  Retour à la connexion
                </Button>
              </div>
            </div>
          ) : screen === 'forgot_password' ? (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <FormField label="Adresse e-mail" required>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@entreprise.fr"
                  className={inputBaseClass}
                />
              </FormField>
              <Button type="submit" variant="primary" className="w-full" disabled={busy}>
                Envoyer le lien de réinitialisation
              </Button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setScreen('signin');
                }}
                className="w-full text-center text-xs text-[#525D70] hover:text-[#101827]"
              >
                Retour à la connexion
              </button>
            </form>
          ) : screen === 'signup' ? (
            <form onSubmit={handleSignUp} className="space-y-4">
              <FormField label="Nom complet" required>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Camille Dupont"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Adresse e-mail professionnelle" required>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="camille@entreprise.fr"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Mot de passe (min. 8 caractères)" required>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>
              <Button type="submit" variant="primary" className="w-full" disabled={busy}>
                <UserPlus className="h-3.5 w-3.5 text-[#32CDBB]" />
                <span>Créer mon compte</span>
              </Button>
              <p className="text-center text-xs text-[#525D70]">
                Déjà inscrit ?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setScreen('signin');
                  }}
                  className="font-semibold text-[#0E7C70] hover:underline"
                >
                  Se connecter
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleSignIn} className="space-y-4">
              <FormField label="Adresse e-mail" required>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@entreprise.fr"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Mot de passe" required>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setScreen('forgot_password');
                  }}
                  className="text-xs text-[#0E7C70] hover:underline"
                >
                  Mot de passe oublié ?
                </button>
              </div>
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={busy || !rateAllowance.allowed}
              >
                <Shield className="h-3.5 w-3.5 text-[#32CDBB]" />
                <span>Se connecter</span>
              </Button>
              <p className="text-center text-xs text-[#525D70]">
                Pas encore de compte ?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setScreen('signup');
                  }}
                  className="font-semibold text-[#0E7C70] hover:underline"
                >
                  Créer un compte
                </button>
              </p>
            </form>
          )}
        </SurfaceCard>

        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#525D70]">
          {mode === 'auth' && portalIntent && onSwitchToInternalLogin ? (
            <button
              type="button"
              onClick={onSwitchToInternalLogin}
              className="font-medium text-[#101827] hover:underline"
            >
              Accès collaborateur CRM interne
            </button>
          ) : mode === 'auth' && !portalIntent && onSwitchToPortalLogin ? (
            <button
              type="button"
              onClick={onSwitchToPortalLogin}
              className="font-medium text-[#0E7C70] hover:underline"
            >
              Vous êtes client ? Accéder au Portail Client séparé
            </button>
          ) : null}

          {onOpenStatusPage && (
            <button
              type="button"
              onClick={onOpenStatusPage}
              className="inline-flex items-center gap-1 text-[#525D70] hover:text-[#101827] hover:underline"
            >
              <Activity className="h-3.5 w-3.5 text-[#0E7C70]" />
              <span>État du service</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface CreateOrganizationModalProps {
  open: boolean;
  ownerName?: string;
  onClose: () => void;
  onCreated: (org: Organization) => Promise<void>;
  onAcceptedInvite: (organizationId: string) => Promise<void>;
}

export function CreateOrganizationModal({
  open,
  ownerName,
  onClose,
  onCreated,
  onAcceptedInvite,
}: CreateOrganizationModalProps) {
  const [name, setName] = useState('');
  const [sector, setSector] = useState('Services B2B');
  const [city, setCity] = useState('Paris');
  const [token, setToken] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      const created = await authService.createOrganization({
        name,
        sector,
        city,
        ownerName,
      });
      setName('');
      await onCreated(created);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur création.');
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async (e: FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const member = await authService.acceptInvitation(token);
      setToken('');
      await onAcceptedInvite(member.organizationId);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Jeton invalide.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Nouvelle organisation ou invitation"
      subtitle="Isolation multi-entreprise Supabase (RLS)"
      onClose={onClose}
    >
      <div className="space-y-6">
        {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}

        <form onSubmit={handleCreate} className="space-y-4">
          <FormField label="Nom de la nouvelle organisation" required>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. Studio Nord Lyon"
              className={inputBaseClass}
            />
          </FormField>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Secteur">
              <input
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
            <FormField label="Ville">
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={busy}>
              <CheckCircle2 className="h-3.5 w-3.5 text-[#32CDBB]" />
              <span>Créer l’organisation</span>
            </Button>
          </div>
        </form>

        <div className="border-t border-[#E2E0D8] pt-4">
          <form onSubmit={handleAccept} className="space-y-3">
            <FormField label="Rejoindre avec un jeton d’invitation">
              <input
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Jeton d’invitation..."
                className={`${inputBaseClass} font-mono text-xs`}
              />
            </FormField>
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="outline-accent"
                disabled={busy || !token.trim()}
              >
                Accepter l’invitation
              </Button>
            </div>
          </form>
        </div>
      </div>
    </ModalDialog>
  );
}
