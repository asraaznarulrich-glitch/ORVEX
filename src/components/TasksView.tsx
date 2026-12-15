import { FormEvent, useEffect, useMemo, useState } from 'react';
import { CheckSquare, Plus } from 'lucide-react';
import {
  Company,
  Contact,
  CreateTaskInput,
  CrmTask,
  Individual,
  RecordEntityType,
  TaskPriority,
  TaskStatus,
  TeamMember,
} from '../types/crm';
import {
  AlertBanner,
  Button,
  EmptyState,
  FormField,
  PageHeader,
  SegmentedControl,
  SurfaceCard,
  compactSelectClass,
  inputBaseClass,
  selectBaseClass,
} from './ui/DesignSystem';

interface TasksViewProps {
  organizationId: string;
  tasks: CrmTask[];
  teamMembers: TeamMember[];
  companies: Company[];
  individuals: Individual[];
  contacts: Contact[];
  onOpenRecord: (
    entityType: RecordEntityType,
    entityId: string,
    label: string,
    sublabel: string
  ) => void;
  onCreateTask: (input: CreateTaskInput) => Promise<void>;
  onUpdateTaskStatus: (taskId: string, status: TaskStatus) => Promise<void>;
}

export function TasksView({
  organizationId,
  tasks,
  teamMembers,
  companies,
  individuals,
  contacts,
  onOpenRecord,
  onCreateTask,
  onUpdateTaskStatus,
}: TasksViewProps) {
  const [statusFilter, setStatusFilter] = useState<'Toutes' | TaskStatus>('Toutes');
  const [memberFilter, setMemberFilter] = useState<string>('Tous');

  // Creation form: 1 assignee + N observers
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Normale');
  const [dueDate, setDueDate] = useState('2026-12-22');
  const [assigneeId, setAssigneeId] = useState(teamMembers[0]?.id ?? '');
  const [observerIds, setObserverIds] = useState<string[]>([]);
  const [linkedRef, setLinkedRef] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Synchronise responsable, observateurs et filtres au changement d'organisation
  useEffect(() => {
    if (!teamMembers.some((m) => m.id === assigneeId)) {
      setAssigneeId(teamMembers[0]?.id ?? '');
    }
    setObserverIds((prev) =>
      prev.filter((id) => teamMembers.some((m) => m.id === id))
    );
    if (memberFilter !== 'Tous' && !teamMembers.some((m) => m.id === memberFilter)) {
      setMemberFilter('Tous');
    }
    setLinkedRef('');
    setErrorMsg(null);
  }, [organizationId, teamMembers]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesStatus = statusFilter === 'Toutes' || t.status === statusFilter;
      const matchesMember =
        memberFilter === 'Tous' ||
        t.assigneeId === memberFilter ||
        t.observerIds.includes(memberFilter);
      return matchesStatus && matchesMember;
    });
  }, [tasks, statusFilter, memberFilter]);

  const getMemberName = (id: string) =>
    teamMembers.find((m) => m.id === id)?.name ?? 'Membre';

  const getLinkedLabel = (task: CrmTask): string | null => {
    if (!task.linkedEntityType || !task.linkedEntityId) return null;
    if (task.linkedEntityType === 'company') {
      return companies.find((c) => c.id === task.linkedEntityId)?.name ?? null;
    }
    if (task.linkedEntityType === 'individual') {
      const ind = individuals.find((i) => i.id === task.linkedEntityId);
      return ind ? `${ind.firstName} ${ind.lastName}` : null;
    }
    const cont = contacts.find((c) => c.id === task.linkedEntityId);
    return cont ? `${cont.firstName} ${cont.lastName}` : null;
  };

  const toggleObserver = (memberId: string) => {
    if (memberId === assigneeId) return;
    setObserverIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      let linkedEntityType: RecordEntityType | undefined;
      let linkedEntityId: string | undefined;
      if (linkedRef) {
        const [type, id] = linkedRef.split(':');
        linkedEntityType = type as RecordEntityType;
        linkedEntityId = id;
      }

      await onCreateTask({
        organizationId,
        title: title.trim(),
        description: description.trim(),
        status: 'À faire',
        priority,
        dueDate,
        assigneeId,
        observerIds: observerIds.filter((id) => id !== assigneeId),
        linkedEntityType,
        linkedEntityId,
      });
      setTitle('');
      setDescription('');
      setObserverIds([]);
      setLinkedRef('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la création de la tâche.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tâches CRM"
        description="Chaque tâche possède exactement un responsable unique et zéro ou plusieurs observateurs."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left 2 cols: Tasks list */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SegmentedControl
              ariaLabel="Filtrer par statut de tâche"
              value={statusFilter}
              options={[
                { value: 'Toutes', label: 'Toutes' },
                { value: 'À faire', label: 'À faire' },
                { value: 'En cours', label: 'En cours' },
                { value: 'Terminée', label: 'Terminée' },
              ]}
              onChange={setStatusFilter}
            />

            <select
              aria-label="Filtrer par membre"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              className="rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-xs font-medium text-[#101827] outline-none focus-visible:border-[#0E7C70]"
            >
              <option value="Tous">Tous les membres</option>
              {teamMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <SurfaceCard>
            {filteredTasks.length === 0 ? (
              <EmptyState title="Aucune tâche ne correspond à ces filtres." />
            ) : (
              <div className="divide-y divide-[#E2E0D8]">
                {filteredTasks.map((task) => {
                  const linkedLabel = getLinkedLabel(task);
                  return (
                    <article
                      key={task.id}
                      className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-start sm:justify-between hover:bg-[#FAF9F6] transition-colors"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#525D70]">
                          <span className="font-medium text-[#0E7C70]">
                            Priorité {task.priority}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Échéance : {task.dueDate}
                          </span>
                        </div>

                        <h2
                          className={`text-sm font-semibold ${
                            task.status === 'Terminée'
                              ? 'line-through text-[#525D70]'
                              : 'text-[#101827]'
                          }`}
                        >
                          {task.title}
                        </h2>

                        {task.description && (
                          <p className="text-xs text-[#525D70] leading-relaxed">
                            {task.description}
                          </p>
                        )}

                        <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#525D70]">
                          <span>
                            Responsable :{' '}
                            <strong className="font-medium text-[#101827]">
                              {getMemberName(task.assigneeId)}
                            </strong>
                          </span>
                          <span>
                            Observateurs :{' '}
                            {task.observerIds.length > 0
                              ? task.observerIds.map(getMemberName).join(', ')
                              : 'Aucun'}
                          </span>
                          {linkedLabel &&
                            task.linkedEntityType &&
                            task.linkedEntityId && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenRecord(
                                    task.linkedEntityType!,
                                    task.linkedEntityId!,
                                    linkedLabel,
                                    task.linkedEntityType === 'company'
                                      ? 'Entreprise'
                                      : task.linkedEntityType === 'individual'
                                        ? 'Particulier'
                                        : 'Contact'
                                  )
                                }
                                className="font-medium text-[#0E7C70] hover:underline"
                              >
                                Fiche : {linkedLabel}
                              </button>
                            )}
                        </div>
                      </div>

                      <div className="shrink-0">
                        <select
                          aria-label={`Statut de la tâche ${task.title}`}
                          value={task.status}
                          onChange={(e) =>
                            onUpdateTaskStatus(task.id, e.target.value as TaskStatus)
                          }
                          className={compactSelectClass}
                        >
                          <option value="À faire">À faire</option>
                          <option value="En cours">En cours</option>
                          <option value="Terminée">Terminée</option>
                        </select>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </SurfaceCard>
        </div>

        {/* Right col: Create task with 1 assignee + N observers */}
        <SurfaceCard padded className="self-start">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-[#0E7C70]" />
              <h2 className="text-sm font-semibold text-[#101827]">Nouvelle tâche</h2>
            </div>

            <FormField label="Intitulé" required>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Relancer devis annuel"
                className={inputBaseClass}
              />
            </FormField>

            <FormField label="Description">
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Priorité">
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className={selectBaseClass}
                >
                  <option value="Basse">Basse</option>
                  <option value="Normale">Normale</option>
                  <option value="Haute">Haute</option>
                </select>
              </FormField>
              <FormField label="Échéance">
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className={`${inputBaseClass} font-mono text-xs`}
                />
              </FormField>
            </div>

            <FormField label="Responsable unique" required>
              <select
                required
                value={assigneeId}
                onChange={(e) => {
                  const nextAssignee = e.target.value;
                  setAssigneeId(nextAssignee);
                  setObserverIds((prev) => prev.filter((id) => id !== nextAssignee));
                }}
                className={selectBaseClass}
              >
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} — {m.role}
                  </option>
                ))}
              </select>
            </FormField>

            <div>
              <span className="block text-xs font-medium text-[#101827] mb-1.5">
                Observateurs (plusieurs choix possibles)
              </span>
              <div className="space-y-1.5 rounded-lg border border-[#E2E0D8] bg-[#FAF9F6] p-3">
                {teamMembers
                  .filter((m) => m.id !== assigneeId)
                  .map((member) => (
                    <label
                      key={member.id}
                      className="flex items-center gap-2 text-xs text-[#101827] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={observerIds.includes(member.id)}
                        onChange={() => toggleObserver(member.id)}
                        className="rounded border-[#E2E0D8] accent-[#0E7C70]"
                      />
                      <span>{member.name}</span>
                    </label>
                  ))}
              </div>
            </div>

            <FormField label="Fiche associée (optionnel)">
              <select
                value={linkedRef}
                onChange={(e) => setLinkedRef(e.target.value)}
                className={selectBaseClass}
              >
                <option value="">Aucune fiche liée</option>
                <optgroup label="Entreprises">
                  {companies.map((c) => (
                    <option key={c.id} value={`company:${c.id}`}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Particuliers">
                  {individuals.map((i) => (
                    <option key={i.id} value={`individual:${i.id}`}>
                      {i.firstName} {i.lastName}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Contacts">
                  {contacts.map((c) => (
                    <option key={c.id} value={`contact:${c.id}`}>
                      {c.firstName} {c.lastName}
                    </option>
                  ))}
                </optgroup>
              </select>
            </FormField>

            {errorMsg && <AlertBanner tone="error">{errorMsg}</AlertBanner>}

            <Button type="submit" variant="primary" className="w-full">
              <Plus className="h-3.5 w-3.5 text-[#32CDBB]" />
              <span>Créer la tâche</span>
            </Button>
          </form>
        </SurfaceCard>
      </div>
    </div>
  );
}
