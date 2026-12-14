import { FormEvent, useState } from 'react';
import { X } from 'lucide-react';
import {
  Company,
  CompanyStatus,
  CreateCompanyInput,
  CreateContactInput,
  CreateIndividualInput,
  IndividualSegment,
  PreferredChannel,
} from '../types/crm';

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

  if (!kind) return null;

  const titles: Record<Exclude<CreateModalKind, null>, string> = {
    company: 'Nouvelle entreprise (B2B)',
    individual: 'Nouveau particulier (B2C)',
    contact: 'Nouveau contact',
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (kind === 'company') {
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
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#101827]/55 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-modal-title"
        className="relative z-10 w-full max-w-lg rounded-xl border border-[#E2E0D8] bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#E2E0D8] px-6 py-4">
          <div>
            <h2 id="create-modal-title" className="text-base font-semibold text-[#101827]">
              {titles[kind]}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-[#525D70]">
              Données d’exemple · organizationId : {organizationId}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="rounded-md p-1.5 text-[#525D70] hover:bg-[#F4F3EF] hover:text-[#101827] transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {kind === 'company' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Nom commercial *
                  </label>
                  <input
                    required
                    value={compName}
                    onChange={(e) => setCompName(e.target.value)}
                    placeholder="Ex. Alpine Systèmes"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Raison sociale
                  </label>
                  <input
                    value={compLegalName}
                    onChange={(e) => setCompLegalName(e.target.value)}
                    placeholder="Ex. Alpine Systèmes SAS"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Secteur d’activité
                  </label>
                  <input
                    value={compIndustry}
                    onChange={(e) => setCompIndustry(e.target.value)}
                    placeholder="Ex. Ingénierie"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Statut
                  </label>
                  <select
                    value={compStatus}
                    onChange={(e) => setCompStatus(e.target.value as CompanyStatus)}
                    className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  >
                    <option value="Prospect">Prospect</option>
                    <option value="Actif">Actif</option>
                    <option value="Partenaire">Partenaire</option>
                    <option value="En pause">En pause</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    SIRET
                  </label>
                  <input
                    value={compSiret}
                    onChange={(e) => setCompSiret(e.target.value)}
                    placeholder="812 490 318 00024"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 font-mono text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Ville
                  </label>
                  <input
                    value={compCity}
                    onChange={(e) => setCompCity(e.target.value)}
                    placeholder="Lyon"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Email général
                  </label>
                  <input
                    type="email"
                    value={compEmail}
                    onChange={(e) => setCompEmail(e.target.value)}
                    placeholder="contact@entreprise.fr"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Téléphone
                  </label>
                  <input
                    value={compPhone}
                    onChange={(e) => setCompPhone(e.target.value)}
                    placeholder="+33 1 40 00 00 00"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 font-mono text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#101827] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={compNotes}
                  onChange={(e) => setCompNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                />
              </div>
            </>
          )}

          {kind === 'individual' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Prénom *
                  </label>
                  <input
                    required
                    value={indFirstName}
                    onChange={(e) => setIndFirstName(e.target.value)}
                    placeholder="Ex. Sophie"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Nom *
                  </label>
                  <input
                    required
                    value={indLastName}
                    onChange={(e) => setIndLastName(e.target.value)}
                    placeholder="Ex. Laurent"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Email *
                  </label>
                  <input
                    required
                    type="email"
                    value={indEmail}
                    onChange={(e) => setIndEmail(e.target.value)}
                    placeholder="sophie.laurent@exemple.fr"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Téléphone
                  </label>
                  <input
                    value={indPhone}
                    onChange={(e) => setIndPhone(e.target.value)}
                    placeholder="+33 6 00 00 00 00"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 font-mono text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Ville
                  </label>
                  <input
                    value={indCity}
                    onChange={(e) => setIndCity(e.target.value)}
                    placeholder="Nantes"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Segment B2C
                  </label>
                  <select
                    value={indSegment}
                    onChange={(e) => setIndSegment(e.target.value as IndividualSegment)}
                    className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  >
                    <option value="Prospect">Prospect</option>
                    <option value="Client">Client</option>
                    <option value="VIP">VIP</option>
                    <option value="Ancien client">Ancien client</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#101827] mb-1">
                  Adresse
                </label>
                <input
                  value={indAddress}
                  onChange={(e) => setIndAddress(e.target.value)}
                  placeholder="12 rue de la Paix, 44000 Nantes"
                  className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#101827] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={indNotes}
                  onChange={(e) => setIndNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                />
              </div>
            </>
          )}

          {kind === 'contact' && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Prénom *
                  </label>
                  <input
                    required
                    value={contFirstName}
                    onChange={(e) => setContFirstName(e.target.value)}
                    placeholder="Ex. Marc"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Nom *
                  </label>
                  <input
                    required
                    value={contLastName}
                    onChange={(e) => setContLastName(e.target.value)}
                    placeholder="Ex. Chevalier"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Email *
                  </label>
                  <input
                    required
                    type="email"
                    value={contEmail}
                    onChange={(e) => setContEmail(e.target.value)}
                    placeholder="m.chevalier@exemple.fr"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#101827] mb-1">
                    Téléphone
                  </label>
                  <input
                    value={contPhone}
                    onChange={(e) => setContPhone(e.target.value)}
                    placeholder="+33 6 00 00 00 00"
                    className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 font-mono text-sm outline-none focus-visible:border-[#0E7C70]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#101827] mb-1">
                  Canal préféré
                </label>
                <select
                  value={contChannel}
                  onChange={(e) => setContChannel(e.target.value as PreferredChannel)}
                  className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                >
                  <option value="Email">Email</option>
                  <option value="Téléphone">Téléphone</option>
                  <option value="Visio">Visio</option>
                </select>
              </div>

              <div className="rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3.5 space-y-3">
                <p className="text-xs font-semibold text-[#101827]">
                  Rattachement entreprise initial (d’autres entreprises pourront être ajoutées
                  depuis la fiche)
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs text-[#525D70] mb-1">Entreprise</label>
                    <select
                      value={contCompanyId}
                      onChange={(e) => setContCompanyId(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                    >
                      <option value="">Aucune pour l’instant</option>
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#525D70] mb-1">
                      Rôle dans cette entreprise
                    </label>
                    <input
                      value={contRole}
                      onChange={(e) => setContRole(e.target.value)}
                      placeholder="Ex. Directeur technique"
                      className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                    />
                  </div>
                </div>
                {contCompanyId && (
                  <div>
                    <label className="block text-xs text-[#525D70] mb-1">Département</label>
                    <input
                      value={contDepartment}
                      onChange={(e) => setContDepartment(e.target.value)}
                      placeholder="Ex. Ingénierie"
                      className="w-full rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#101827] mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={contNotes}
                  onChange={(e) => setContNotes(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 text-sm outline-none focus-visible:border-[#0E7C70]"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#E2E0D8] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#E2E0D8] px-4 py-2 text-xs font-medium text-[#101827] hover:bg-[#F4F3EF] transition-colors"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#101827] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B] disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Enregistrement...' : 'Créer dans les données d’exemple'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
