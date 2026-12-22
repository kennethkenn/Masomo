"use client";

import { useActionState, useState } from "react";
import { AlertTriangle, Send } from "lucide-react";
import { logCommunication, type CommunicationFormState } from "./actions";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import {
  COMMUNICATION_AUDIENCES,
  COMMUNICATION_AUDIENCE_LABELS,
  COMMUNICATION_CHANNELS,
  COMMUNICATION_CHANNEL_LABELS,
  type CommunicationAudienceValue,
} from "@/lib/domain/operations";

export function CommunicationForm({
  classes,
  students,
  allowAll,
}: {
  classes: { id: string; name: string }[];
  students: {
    id: string;
    firstName: string;
    lastName: string;
    admNo: string;
    className: string;
    guardianName: string;
    guardianPhone: string;
  }[];
  allowAll: boolean;
}) {
  const [state, formAction, pending] = useActionState<
    CommunicationFormState | undefined,
    FormData
  >(logCommunication, undefined);
  const [audience, setAudience] = useState<CommunicationAudienceValue>("CLASS");
  const audiences = COMMUNICATION_AUDIENCES.filter((value) => allowAll || value !== "ALL");

  return (
    <form action={formAction} className="space-y-4 p-5">
      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" /> {state.error}
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Audience" htmlFor="comm-audience" required>
          <Select
            id="comm-audience"
            name="audience"
            value={audience}
            onChange={(event) => setAudience(event.target.value as CommunicationAudienceValue)}
            required
          >
            {audiences.map((value) => (
              <option key={value} value={value}>
                {COMMUNICATION_AUDIENCE_LABELS[value]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Channel" htmlFor="comm-channel" required>
          <Select id="comm-channel" name="channel" defaultValue="SMS" required>
            {COMMUNICATION_CHANNELS.map((channel) => (
              <option key={channel} value={channel}>
                {COMMUNICATION_CHANNEL_LABELS[channel]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {audience === "CLASS" ? (
        <Field label="Class" htmlFor="comm-class" required>
          <Select id="comm-class" name="classId" defaultValue="" required>
            <option value="">Select class</option>
            {classes.map((klass) => (
              <option key={klass.id} value={klass.id}>
                {klass.name}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      {audience === "STUDENT" ? (
        <Field label="Learner &amp; guardian" htmlFor="comm-student" required>
          <Select id="comm-student" name="studentId" defaultValue="" required>
            <option value="">Select learner</option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.firstName} {student.lastName} · {student.admNo} · {student.className}
                {student.guardianName
                  ? ` · ${student.guardianName}${student.guardianPhone ? ` (${student.guardianPhone})` : ""}`
                  : ""}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}

      <Field label="Subject" htmlFor="comm-subject" required>
        <Input
          id="comm-subject"
          name="subject"
          required
          placeholder="e.g. Term 2 closing day and report collection"
        />
      </Field>

      <Field label="Message" htmlFor="comm-body" required>
        <Textarea
          id="comm-body"
          name="body"
          rows={5}
          required
          placeholder="Write the message sent to parents or guardians."
        />
      </Field>

      <p className="text-xs text-muted">
        This records a message already sent by the selected channel; it keeps a shared contact log for
        follow-up and audit.
      </p>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          <Send className="size-4" /> {pending ? "Recording…" : "Log communication"}
        </Button>
      </div>
    </form>
  );
}
