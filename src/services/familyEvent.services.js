
import FamilyEvent from "../models/familyEvent.modal.js";
import appError from "../exceptions/appError.js";
import statusCode from "../constants/statusCode.js";

const familyEventServices = {
  createFamilyEvent: async ({ familyId, userId, eventData }) => {
    if (!familyId || !userId) {
      throw new appError(
        "Family and authenticated user information are required.",
        statusCode.BAD_REQUEST
      );
    }

    const {
      recordType,
      eventType,
      title,
      description,
      startsAt,
      endsAt,
      timezone,
      venue,
      celebrant,
      celebrantName,
      ageAtEvent,
      severity,
      status,
    } = eventData;

    // Validate required fields.
    if (
      !recordType ||
      !eventType ||
      !title?.trim() ||
      !description?.trim() ||
      !startsAt ||
      !timezone
    ) {
      throw new appError(
        "Please provide all required event information.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate record type.
    if (!["event", "incident"].includes(recordType)) {
      throw new appError(
        "Invalid record type.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate event date.
    const eventDate = new Date(startsAt);

    if (Number.isNaN(eventDate.getTime())) {
      throw new appError(
        "Please provide a valid event date and time.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate timezone.
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    } catch {
      throw new appError(
        "Please provide a valid timezone.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate incident-specific information.
    if (
      recordType === "incident" &&
      !["low", "medium", "high", "critical"].includes(severity)
    ) {
      throw new appError(
        "Please provide a valid incident severity.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate birthday-specific information.
    if (
      eventType === "birthday" &&
      !celebrantName?.trim()
    ) {
      throw new appError(
        "Please provide the celebrant's name.",
        statusCode.BAD_REQUEST
      );
    }

    // Automatically determine the category.
    const category = eventData.category || eventType;

    const newEvent = await FamilyEvent.create({
      family: familyId,
      createdBy: userId,

      recordType,
      eventType,
      category,

      title: title.trim(),
      description: description.trim(),

      startsAt: eventDate,
      endsAt: endsAt ? new Date(endsAt) : null,

      timezone,
      venue: venue?.trim() || "",

      // Birthday information.
      celebrant:
        recordType === "event" ? celebrant || null : null,

      celebrantName:
        recordType === "event" ? celebrantName?.trim() || "" : "",

      ageAtEvent:
        recordType === "event" && ageAtEvent !== undefined &&
        ageAtEvent !== null && ageAtEvent !== ""
          ? Number(ageAtEvent)
          : null,

      // Incident information.
      reportedBy:
        recordType === "incident" ? userId : null,

      severity:
        recordType === "incident" ? severity : null,

      resolutionDetails: "",

      status: status || "scheduled",
    });

    return newEvent;
  },
};

export default familyEventServices;
