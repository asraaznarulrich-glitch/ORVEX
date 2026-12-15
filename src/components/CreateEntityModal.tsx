import { FormEvent, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import {
  Company,
  CompanyStatus,
  CreateCompanyInput,
  CreateContactInput,
  CreateIndividualInput,
  IndividualSegment,
  PreferredChannel,
} from '../types/crm';
import {
  AlertBanner,
  Button,
  FormField,
  ModalDialog,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

export type CreateModalKind = 'company' | 'individual' | 'contact' | null;

interface CreateEntityModalProps {
  kind: CreateModalKind;
  organizationId: string;
  companies: Company[];
  onClose: () => void;
  onCreateCompany: (input: CreateCompanyInput) => Promise<void>;
  onCreateIndividual: (input: CreateIndividualInput) => Promise<void>;
  onCreateContact: (input: CreateContactInput) => Promise<void>;
}

export function CreateEntityModal({
  kind,
  organizationId,
  companies,
  onClose,
  onCreateCompany,
  onCreateIndividual,
  onCreateContact,
}: CreateEntityModalProps) {
  // Company state
  const [compName, setCompName] = useState('');
  const [compLegalName, setCompLegalName] = useState('');
  const [compSiret, setCompSiret] = useState('');
  const [compIndustry, setCompIndustry] = useState('');
  const [compCity, setCompCity] = useState('');
  const [compEmail, setCompEmail] = useState('');
  const [compPhone, setCompPhone] = useState('');
  const [compStatus, setCompStatus] = useState<CompanyStatus>('Prospect');
  const [compNotes, setCompNotes] = useState('');

  // Individual state
  const [indFirstName, setIndFirstName] = useState('');
  const [indLastName, setIndLastName] = useState('');
  const [indEmail, setIndEmail] = useState('');
  const [indPhone, setIndPhone] = useState('');
  const [indCity, setIndCity] = useState('');
  const [indAddress, setIndAddress] = useState('');
  const [indSegment, setIndSegment] = useState<IndividualSegment>('Prospect');
  const [indNotes, setIndNotes] = useState('');

  // Contact state
  const [contFirstName, setContFirstName] = useState('');
  const [contLastName, setContLastName] = useState('');
  const [contEmail, setContEmail] = useState('');
  const [contPhone, setContPhone] = useState('');
  const [contChannel, setContChannel] = useState<PreferredChannel>('Email');
  const [contCompanyId, setContCompanyId] = useState(companies[0]?.id ?? '');
  const [contRole, setContRole] = useState('');
  const [contDepartment, setContDepartment] = useState('');
  const [contNotes, setContNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Réinitialise les champs et synchronise les entreprises de l'organisation active
  useEffect(() => {
    setErrorMsg(null);
    setCompName('');
    setCompLegalName('');
    setCompSiret('');
    setCompIndustry('');
    setCompCity('');
    setCompEmail('');
    setCompPhone('');
    setCompStatus('Prospect');
    setCompNotes('');

    setIndFirstName('');
    setIndLastName('');
    setIndEmail('');
    setIndPhone('');
    setIndCity('');
    setIndAddress('');
    setIndSegment('Prospect');
    setIndNotes('');

    setContFirstName('');
    setContLastName('');
    setContEmail('');
    setContPhone('');
    setContChannel('Email');
    setContCompanyId(companies[0]?.id ?? '');
    setContRole('');
    setContDepartment('');
    setContNotes('');
  }, [kind, organizationId, companies]);

  if (!kind) return null;

  const titles: Record<Exclude<CreateModalKind, null>, string> = {
    company: 'Nouvelle entreprise (B2B)',
    individual: 'Nouveau particulier (B2C)',
    contact: 'Nouveau contact',
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (kind === 'company') {
        if (!compName.trim()) {
          throw new Error('Le nom commercial de l’entreprise est obligatoire.');
        }
        await onCreateCompany({
          organizationId,
          name: compName.trim(),
          legalName: compLegalName.trim() || compName.trim(),
          siret: compSiret.trim() || '000 000 000 00000',
          industry: compIndustry.trim() || 'Services B2B',
          city: compCity.trim() || 'Paris',
          country: 'France',
          website: '',
          email: compEmail.trim(),
          phone: compPhone.trim(),
          annualRevenueEur: 0,
          employeeCount: 1,
          status: compStatus,
          notes: compNotes.trim(),
        });
      } else if (kind === 'individual') {
        if (!indFirstName.trim() || !indLastName.trim()) {
          throw new Error('Le prénom et le nom du particulier sont obligatoires.');
        }
        await onCreateIndividual({
          organizationId,
          firstName: indFirstName.trim(),
          lastName: indLastName.trim(),
          email: indEmail.trim(),
          phone: indPhone.trim(),
          city: indCity.trim() || 'Paris',
          address: indAddress.trim(),
          segment: indSegment,
          notes: indNotes.trim(),
        });
      } else if (kind === 'contact') {
        if (!contFirstName.trim() || !contLastName.trim()) {
          throw new Error('Le prénom et le nom du contact sont obligatoires.');
        }
        await onCreateContact({
          organizationId,
          firstName: contFirstName.trim(),
          lastName: contLastName.trim(),
          email: contEmail.trim(),
          phone: contPhone.trim(),
          linkedinHandle: '',
          preferredChannel: contChannel,
          notes: contNotes.trim(),
          initialCompanyLink: contCompanyId
            ? {
                companyId: contCompanyId,
                role: contRole.trim() || 'Interlocuteur',
                department: contDepartment.trim() || 'Général',
                isPrimary: true,
              }
            : undefined,
        });
      }
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la création de la fiche.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={Boolean(kind)}
      title={titles[kind]}
      subtitle={
        isSupabaseConfigured
          ? `organizationId : ${organizationId}`
          : `Données d’exemple · organizationId : ${organizationId}`
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {kind === 'company' && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Nom commercial" required>
                <input
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="Ex. Alpine Systèmes"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Raison sociale">
                <input
                  value={compLegalName}
                  onChange={(e) => setCompLegalName(e.target.value)}
                  placeholder="Ex. Alpine Systèmes SAS"
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Secteur d’activité">
                <input
                  value={compIndustry}
                  onChange={(e) => setCompIndustry(e.target.value)}
                  placeholder="Ex. Ingénierie"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Statut">
                <select
                  value={compStatus}
                  onChange={(e) => setCompStatus(e.target.value as CompanyStatus)}
                  className={selectBaseClass}
                >
                  <option value="Prospect">Prospect</option>
                  <option value="Actif">Actif</option>
                  <option value="Partenaire">Partenaire</option>
                  <option value="En pause">En pause</option>
                </select>
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="SIRET">
                <input
                  value={compSiret}
                  onChange={(e) => setCompSiret(e.target.value)}
                  placeholder="812 490 318 00024"
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
              <FormField label="Ville">
                <input
                  value={compCity}
                  onChange={(e) => setCompCity(e.target.value)}
                  placeholder="Lyon"
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Email général">
                <input
                  type="email"
                  value={compEmail}
                  onChange={(e) => setCompEmail(e.target.value)}
                  placeholder="contact@entreprise.fr"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Téléphone">
                <input
                  value={compPhone}
                  onChange={(e) => setCompPhone(e.target.value)}
                  placeholder="+33 1 40 00 00 00"
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <FormField label="Notes internes">
              <textarea
                rows={2}
                value={compNotes}
                onChange={(e) => setCompNotes(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </>
        )}

        {kind === 'individual' && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Prénom" required>
                <input
                  required
                  value={indFirstName}
                  onChange={(e) => setIndFirstName(e.target.value)}
                  placeholder="Ex. Sophie"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Nom" required>
                <input
                  required
                  value={indLastName}
                  onChange={(e) => setIndLastName(e.target.value)}
                  placeholder="Ex. Laurent"
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Email" required>
                <input
                  required
                  type="email"
                  value={indEmail}
                  onChange={(e) => setIndEmail(e.target.value)}
                  placeholder="sophie.laurent@exemple.fr"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Téléphone">
                <input
                  value={indPhone}
                  onChange={(e) => setIndPhone(e.target.value)}
                  placeholder="+33 6 00 00 00 00"
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Ville">
                <input
                  value={indCity}
                  onChange={(e) => setIndCity(e.target.value)}
                  placeholder="Nantes"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Segment B2C">
                <select
                  value={indSegment}
                  onChange={(e) => setIndSegment(e.target.value as IndividualSegment)}
                  className={selectBaseClass}
                >
                  <option value="Prospect">Prospect</option>
                  <option value="Client">Client</option>
                  <option value="VIP">VIP</option>
                  <option value="Ancien client">Ancien client</option>
                </select>
              </FormField>
            </div>

            <FormField label="Adresse">
              <input
                value={indAddress}
                onChange={(e) => setIndAddress(e.target.value)}
                placeholder="12 rue de la Paix, 44000 Nantes"
                className={inputBaseClass}
              />
            </FormField>

            <FormField label="Notes internes">
              <textarea
                rows={2}
                value={indNotes}
                onChange={(e) => setIndNotes(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </>
        )}

        {kind === 'contact' && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Prénom" required>
                <input
                  required
                  value={contFirstName}
                  onChange={(e) => setContFirstName(e.target.value)}
                  placeholder="Ex. Marc"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Nom" required>
                <input
                  required
                  value={contLastName}
                  onChange={(e) => setContLastName(e.target.value)}
                  placeholder="Ex. Chevalier"
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="Email" required>
                <input
                  required
                  type="email"
                  value={contEmail}
                  onChange={(e) => setContEmail(e.target.value)}
                  placeholder="m.chevalier@exemple.fr"
                  className={inputBaseClass}
                />
              </FormField>
              <FormField label="Téléphone">
                <input
                  value={contPhone}
                  onChange={(e) => setContPhone(e.target.value)}
                  placeholder="+33 6 00 00 00 00"
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <FormField label="Canal préféré">
              <select
                value={contChannel}
                onChange={(e) => setContChannel(e.target.value as PreferredChannel)}
                className={selectBaseClass}
              >
                <option value="Email">Email</option>
                <option value="Téléphone">Téléphone</option>
                <option value="Visio">Visio</option>
              </select>
            </FormField>

            <div className="rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3.5 space-y-3">
              <p className="text-xs font-semibold text-[#101827]">
                Rattachement entreprise initial (d’autres entreprises pourront être ajoutées
                depuis la fiche)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Entreprise">
                  <select
                    value={contCompanyId}
                    onChange={(e) => setContCompanyId(e.target.value)}
                    className={selectBaseClass}
                  >
                    <option value="">Aucune pour l’instant</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label="Rôle dans cette entreprise">
                  <input
                    value={contRole}
                    onChange={(e) => setContRole(e.target.value)}
                    placeholder="Ex. Directeur technique"
                    className={inputBaseClass}
                  />
                </FormField>
              </div>
              {contCompanyId && (
                <FormField label="Département">
                  <input
                    value={contDepartment}
                    onChange={(e) => setContDepartment(e.target.value)}
                    placeholder="Ex. Ingénierie"
                    className={inputBaseClass}
                  />
                </FormField>
              )}
            </div>

            <FormField label="Notes internes">
              <textarea
                rows={2}
                value={contNotes}
                onChange={(e) => setContNotes(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>
          </>
        )}

        {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E2E0D8] pt-4">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Enregistrement...' : 'Créer dans les données d’exemple'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
