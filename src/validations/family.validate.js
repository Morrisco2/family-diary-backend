import { z } from 'zod';

export const familySchema = z.object({
  familyName: z
    .string({ required_error: 'name is required' })
    .trim()
    .min(1, { message: 'family name is required' })
    .regex(
      /^[A-Za-z\s'-]+$/,
      { message: 'family name can only contain letters, spaces, apostrophes and hyphens' }
    )
    .max(40, { message: 'family name cannot be more than 40 characters' })
})

export const joinFamilySchema = z.object({
  familyId: z
    .string()
    .regex(
      /^[0-9a-fA-F]{24}$/,
      "Invalid family ID"
    ),
});

export const confirmMemberShema = z.object({
  senderId: z
    .string()
    .regex(
      /^[0-9a-fA-F]{24}$/,
      "Invalid family ID"
    ),
  notificationId: z
    .string()
    .regex(
      /^[0-9a-fA-F]{24}$/,
      "Invalid family ID"
    ),
  familyId: z
    .string()
    .regex(
      /^[0-9a-fA-F]{24}$/,
      "Invalid family ID"
    ),
})

export const cancelRequestSchema = z.object({
  familyId: z
    .string()
    .regex(
      /^[0-9a-fA-F]{24}$/,
      "Invalid family ID"
    ),
  familyName: z
    .string({ required_error: 'name is required' })
    .trim()
    .min(1, { message: 'family name is required' })
    .regex(
      /^[A-Za-z\s'-]+$/,
      { message: 'family name can only contain letters, spaces, apostrophes and hyphens' }
    )
    .max(40, { message: 'family name cannot be more than 40 characters' })
});

export const deleteEventSchema = z.object({
    eventId: z
    .string()
    .regex(
      /^[0-9a-fA-F]{24}$/,
      "Invalid family ID"
    ),
    familyId: z
    .string()
    .regex(
      /^[0-9a-fA-F]{24}$/,
      "Invalid family ID"
    ),
})


const eventTypes = [
  "meeting",
  "birthday",
  "incident",
  "wedding",
  "traditionalMarriage",
  "engagement",
  "anniversary",
  "namingCeremony",
  "babyShower",
  "housewarming",
  "matriculation",
  "graduation",
  "retirement",
  "thanksgiving",
  "churchProgram",
  "prayerMeeting",
  "funeral",
  "memorial",
  "familyReunion",
  "picnic",
  "vacation",
  "sportsDay",
  "seminar",
  "fundraiser",
  "communityService",
];

const severityValues = [
  "low",
  "medium",
  "high",
  "critical",
];

const eventStatusValues = [
  "scheduled",
  "cancelled",
  "completed",
  "active",
  "investigating",
  "resolved",
];


export const createFamilyEventSchema = z
  .object({
    familyId: z
      .string({
        required_error: "Family ID is required",
        invalid_type_error: "Family ID must be a string",
      })
      .trim()
      .regex(/^[0-9a-fA-F]{24}$/, {
        message: "Invalid family ID",
      }),

    recordType: z
      .enum(["event", "incident"], {
        required_error: "Record type is required",
        invalid_type_error: "Invalid record type",
      }),

    eventType: z
      .string({
        required_error: "Event type is required",
      })
      .trim()
      .nonempty({
        message: "Event type is required",
      })
      .refine((value) => eventTypes.includes(value), {
        message: "Invalid event type",
      }),

    title: z
      .string({
        required_error: "Event title is required",
      })
      .trim()
      .nonempty({
        message: "Event title is required",
      })
      .max(150, {
        message: "Event title cannot exceed 150 characters",
      }),

    description: z
      .string({
        required_error: "Description is required",
      })
      .trim()
      .nonempty({
        message: "Description is required",
      })
      .max(3000, {
        message: "Description cannot exceed 3000 characters",
      }),

    startsAt: z
      .string({
        required_error: "Event date and time are required",
      })
      .datetime({
        offset: true,
        message: "Enter a valid event date and time",
      }),

    endsAt: z
      .string()
      .datetime({
        offset: true,
        message: "Enter a valid event end date and time",
      })
      .nullable()
      .optional(),

    timezone: z
      .string()
      .trim()
      .nonempty({
        message: "Timezone is required",
      })
      .default("UTC"),

    venue: z
      .string()
      .trim()
      .max(300, {
        message: "Venue cannot exceed 300 characters",
      })
      .optional()
      .default(""),

    celebrantName: z
      .string()
      .trim()
      .max(150, {
        message: "Celebrant name cannot exceed 150 characters",
      })
      .optional()
      .default(""),

    ageAtEvent: z
      .number({
        invalid_type_error: "Age must be a number",
      })
      .int({
        message: "Age must be a whole number",
      })
      .min(0, {
        message: "Age cannot be negative",
      })
      .nullable()
      .optional(),

    severity: z
      .enum(severityValues, {
        invalid_type_error: "Invalid incident severity",
      })
      .nullable()
      .optional(),

    status: z
      .enum(eventStatusValues)
      .optional()
      .default("scheduled"),
  })
  .superRefine((data, ctx) => {
    // Birthday-specific validation
    if (
      data.recordType === "event" &&
      data.eventType === "birthday"
    ) {
      if (!data.celebrantName?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["celebrantName"],
          message: "Celebrant name is required for birthdays",
        });
      }
    }

    // Incident-specific validation
    if (data.recordType === "incident") {
      if (data.eventType !== "incident") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["eventType"],
          message: "Incident records must have eventType 'incident'",
        });
      }

      if (!data.severity) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["severity"],
          message: "Severity is required for incidents",
        });
      }
    }

    // Prevent an event end time from preceding its start time
    if (data.endsAt && data.startsAt) {
      if (
        new Date(data.endsAt).getTime() <
        new Date(data.startsAt).getTime()
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endsAt"],
          message: "Event end time cannot be before its start time",
        });
      }
    }
  });



export const updateFamilyEventSchema = z
  .object({

    familyId: z
      .string({
        required_error: "Family ID is required",
        invalid_type_error: "Family ID must be a string",
      })
      .trim()
      .regex(/^[0-9a-fA-F]{24}$/, {
        message: "Invalid family ID",
      }),

    recordType: z.enum(
      ["event", "incident"],
      {
        required_error: "Record type is required",
        invalid_type_error: "Invalid record type",
      }
    ),

    eventType: z
      .string({
        required_error: "Event type is required",
      })
      .trim()
      .nonempty({
        message: "Event type is required",
      })
      .refine((value) => eventTypes.includes(value), {
        message: "Invalid event type",
      }),

    title: z
      .string({
        required_error: "Event title is required",
      })
      .trim()
      .nonempty({
        message: "Event title is required",
      })
      .max(150, {
        message: "Event title cannot exceed 150 characters",
      }),

    description: z
      .string({
        required_error: "Description is required",
      })
      .trim()
      .nonempty({
        message: "Description is required",
      })
      .max(3000, {
        message: "Description cannot exceed 3000 characters",
      }),

    startsAt: z
      .string({
        required_error: "Event date and time are required",
      })
      .datetime({
        offset: true,
        message: "Enter a valid event date and time",
      }),

    timezone: z
      .string()
      .trim()
      .nonempty({
        message: "Timezone is required",
      })
      .default("UTC"),

    venue: z
      .string()
      .trim()
      .max(300, {
        message: "Venue cannot exceed 300 characters",
      })
      .optional()
      .default(""),

    celebrantName: z
      .string()
      .trim()
      .max(150, {
        message: "Celebrant name cannot exceed 150 characters",
      })
      .optional()
      .default(""),

    ageAtEvent: z
      .number({
        invalid_type_error: "Age must be a number",
      })
      .int({
        message: "Age must be a whole number",
      })
      .min(0, {
        message: "Age cannot be negative",
      })
      .nullable()
      .optional(),

    severity: z
      .enum(severityValues, {
        invalid_type_error: "Invalid incident severity",
      })
      .nullable()
      .optional(),

    status: z
      .enum(eventStatusValues, {
        invalid_type_error: "Invalid event status",
      })
      .optional()
      .default("scheduled"),
  })
  .superRefine((data, ctx) => {
    // Birthday validation.
    if (data.eventType === "birthday") {
      if (data.recordType !== "event") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recordType"],
          message: "Birthday records must have recordType 'event'",
        });
      }

      if (!data.celebrantName?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["celebrantName"],
          message: "Celebrant name is required for birthdays",
        });
      }
    }

    // Incident validation.
    if (data.eventType === "incident") {
      if (data.recordType !== "incident") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["recordType"],
          message: "Incident records must have recordType 'incident'",
        });
      }

      if (!data.severity) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["severity"],
          message: "Severity is required for incidents",
        });
      }
    }

    // All other event types must use recordType "event".
    if (
      data.eventType !== "incident" &&
      data.recordType !== "event"
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recordType"],
        message: "Non-incident records must have recordType 'event'",
      });
    }
  });

export const updateFamilyEventParamsSchema = z.object({
  eventId: z
    .string({
      required_error: "Event ID is required",
    })
    .regex(/^[0-9a-fA-F]{24}$/, {
      message: "Invalid event ID",
    }),
})