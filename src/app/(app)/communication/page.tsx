import { redirect } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import { formatDateTime } from "@/lib/domain/format";
import {
  COMMUNICATION_AUDIENCE_LABELS,
  COMMUNICATION_CHANNELS,
  COMMUNICATION_CHANNEL_LABELS,
  COMMUNICATION_STATUS_LABELS,
  COMMUNICATION_STATUS_TONES,
  type CommunicationAudienceValue,
  type CommunicationChannelValue,
  type CommunicationStatusValue,
} from "@/lib/domain/operations";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  MetricStrip,
  PageHeader,
  SectionHeading,
  Select,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { CommunicationForm } from "./communication-form";
import { deleteCommunication } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function CommunicationPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("communication.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "COMMUNICATION")) redirect("/forbidden");
  const params = await searchParams;
  const canManage = can(user.role, "communication.manage");
  const scoped = isScopedRole(user.role);
  const scope = scoped && user.staff ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };

  const [classes, students, totalActiveStudents] = await Promise.all([
    db.schoolClass.findMany({
      where: { schoolId: school.id, ...(scoped ? { id: { in: scope.classIds } } : {}) },
      orderBy: [{ level: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.student.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        ...(scoped ? { classId: { in: scope.classIds } } : {}),
      },
      orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        admNo: true,
        firstName: true,
        lastName: true,
        guardianName: true,
        guardianPhone: true,
        class: { select: { name: true } },
      },
    }),
    db.student.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
  ]);

  const requestedChannel = one(params.channel);
  const channelFilter = COMMUNICATION_CHANNELS.includes(requestedChannel as CommunicationChannelValue)
    ? requestedChannel
    : "";

  const visibility = scoped
    ? scope.classIds.length
      ? { OR: [{ audience: "ALL" as const }, { classId: { in: scope.classIds } }] }
      : { audience: "ALL" as const }
    : {};

  const messages = await db.parentCommunication.findMany({
    where: { schoolId: school.id, ...visibility },
    orderBy: { createdAt: "desc" },
    include: {
      student: { select: { id: true, firstName: true, lastName: true, admNo: true } },
      class: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
    },
    take: 200,
  });
  const visibleMessages = channelFilter
    ? messages.filter((message) => message.channel === channelFilter)
    : messages;

  const totalRecipients = messages.reduce((sum, message) => sum + message.recipientCount, 0);
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const thisWeek = messages.filter((message) => message.createdAt >= weekAgo).length;
  const drafts = messages.filter((message) => message.status === "DRAFT").length;

  const notice = one(params.sent)
    ? "Communication logged."
    : one(params.deleted)
      ? "Communication log entry deleted."
      : null;
  const error = one(params.error) || null;

  return (
    <>
      <PageHeader
        title="Parent communication"
        description="Log messages, calls and notices shared with parents and guardians."
        meta={
          scoped ? <Badge tone="neutral">Showing your classes&apos; messages</Badge> : undefined
        }
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Messages logged", value: String(messages.length) },
          { label: "Recipients reached", value: totalRecipients.toLocaleString("en-KE") },
          { label: "Last 7 days", value: String(thisWeek) },
          { label: "Drafts", value: String(drafts), hint: `${totalActiveStudents} active learners` },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_2fr]">
        <div>
          {canManage ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <SectionHeading
                  title="Log a communication"
                  description="Record a message sent to one guardian, a class or all parents."
                />
              </div>
              {students.length ? (
                <CommunicationForm
                  classes={classes}
                  students={students.map((student) => ({
                    id: student.id,
                    admNo: student.admNo,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    className: student.class?.name ?? "Unassigned",
                    guardianName: student.guardianName,
                    guardianPhone: student.guardianPhone,
                  }))}
                  allowAll={!scoped}
                />
              ) : (
                <div className="p-5">
                  <Alert tone="warning">
                    You need active learners in your assigned classes before sending communications.
                  </Alert>
                </div>
              )}
            </Card>
          ) : null}
        </div>

        <div className="space-y-4">
          <form method="get" className="flex flex-wrap items-center gap-2">
            <Select
              name="channel"
              defaultValue={channelFilter}
              aria-label="Channel"
              className="w-auto min-w-36"
            >
              <option value="">All channels</option>
              {COMMUNICATION_CHANNELS.map((channel) => (
                <option key={channel} value={channel}>
                  {COMMUNICATION_CHANNEL_LABELS[channel]}
                </option>
              ))}
            </Select>
            <button type="submit" className={buttonStyles("secondary", "sm")}>
              Filter
            </button>
          </form>

          <Card className="overflow-hidden">
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th>Recipient &amp; message</Th>
                    <Th>Channel</Th>
                    <Th>Reach</Th>
                    <Th>Status</Th>
                    {canManage ? <Th className="text-right">Actions</Th> : null}
                  </tr>
                </thead>
                <tbody>
                  {visibleMessages.length ? (
                    visibleMessages.map((message) => {
                      const audience = message.audience as CommunicationAudienceValue;
                      const channel = message.channel as CommunicationChannelValue;
                      const status = message.status as CommunicationStatusValue;
                      const target = message.student
                        ? `${message.student.firstName} ${message.student.lastName}`
                        : message.class
                          ? message.class.name
                          : "All parents";
                      return (
                        <tr key={message.id} className="align-top">
                          <Td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="neutral">{COMMUNICATION_AUDIENCE_LABELS[audience]}</Badge>
                              <span className="text-xs font-medium text-ink">{target}</span>
                            </div>
                            <p className="mt-1 text-sm font-semibold text-ink">{message.subject}</p>
                            <p className="mt-1 max-w-md whitespace-pre-line text-xs text-muted">
                              {message.body}
                            </p>
                            <p className="mt-1 text-[11px] text-muted">
                              {formatDateTime(message.sentAt ?? message.createdAt)}
                              {message.createdBy ? ` · ${message.createdBy.name}` : ""}
                            </p>
                          </Td>
                          <Td>
                            <Badge tone="info">{COMMUNICATION_CHANNEL_LABELS[channel]}</Badge>
                          </Td>
                          <Td>
                            <span className="tabular text-xs font-semibold text-ink">
                              {message.recipientCount} recipient{message.recipientCount === 1 ? "" : "s"}
                            </span>
                          </Td>
                          <Td>
                            <Badge tone={COMMUNICATION_STATUS_TONES[status]}>
                              {COMMUNICATION_STATUS_LABELS[status]}
                            </Badge>
                          </Td>
                          {canManage ? (
                            <Td className="text-right">
                              <form action={deleteCommunication}>
                                <input type="hidden" name="id" value={message.id} />
                                <Button
                                  type="submit"
                                  variant="ghost"
                                  size="sm"
                                  className="text-danger hover:text-danger"
                                >
                                  Delete
                                </Button>
                              </form>
                            </Td>
                          ) : null}
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={canManage ? 5 : 4} className="py-10">
                        <EmptyState
                          icon={MessageSquare}
                          title="No communications logged"
                          description={
                            channelFilter
                              ? "No messages match the selected channel."
                              : "Messages sent to parents and guardians will appear here."
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>
        </div>
      </div>
    </>
  );
}
