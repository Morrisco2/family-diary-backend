import mongoose from "mongoose";
import Family_event from "../models/familyEvent.modal.js";
import appError from "../exceptions/appError.js";
import statusCode from "../constants/statusCode.js";
import Families from "../models/createFamily.model.js";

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

    // Validate end date if provided.
    const eventEndDate = endsAt ? new Date(endsAt) : null;

    if (
      eventEndDate &&
      (Number.isNaN(eventEndDate.getTime()) ||
        eventEndDate < eventDate)
    ) {
      throw new appError(
        "Please provide a valid event end date.",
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

    // Normalize values before checking for duplicates.
    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    const normalizedVenue = venue?.trim() || "";
    const normalizedCelebrantName =
      recordType === "event" ? celebrantName?.trim() || "" : "";

    const normalizedCelebrant =
      recordType === "event" ? celebrant || null : null;

    const normalizedAgeAtEvent =
      recordType === "event" &&
        ageAtEvent !== undefined &&
        ageAtEvent !== null &&
        ageAtEvent !== ""
        ? Number(ageAtEvent)
        : null;

    const normalizedSeverity =
      recordType === "incident" ? severity : null;

    // Check whether the exact event already exists in this family.
    const existingEvent = await Family_event.findOne({
      family: familyId,
      recordType,
      eventType,
      title: normalizedTitle,
      description: normalizedDescription,
      startsAt: eventDate,
      endsAt: eventEndDate,
      timezone,
      venue: normalizedVenue,
      celebrant: normalizedCelebrant,
      celebrantName: normalizedCelebrantName,
      ageAtEvent: normalizedAgeAtEvent,
      severity: normalizedSeverity,
    });

    if (existingEvent) {
      throw new appError(
        "This exact event already exists in your family records.",
        statusCode.CONFLICT
      );
    }

    // Create the event if no duplicate exists.
    const newEvent = await Family_event.create({
      family: familyId,
      createdBy: userId,

      recordType,
      eventType,
      category,

      title: normalizedTitle,
      description: normalizedDescription,

      startsAt: eventDate,
      endsAt: eventEndDate,

      timezone,
      venue: normalizedVenue,

      celebrant: normalizedCelebrant,
      celebrantName: normalizedCelebrantName,
      ageAtEvent: normalizedAgeAtEvent,

      reportedBy:
        recordType === "incident" ? userId : null,

      severity: normalizedSeverity,

      resolutionDetails: "",

      status: status || "scheduled",
    });

    return newEvent;
  },


  // fetchFamilyEvents: async ({ familyId, userId }) => {
  //   // Validate required information.
  //   if (!familyId || !userId) {
  //     throw new appError(
  //       "Family ID and authenticated user information are required.",
  //       statusCode.BAD_REQUEST
  //     );
  //   }

  //   // Validate MongoDB ObjectId.
  //   if (!mongoose.Types.ObjectId.isValid(familyId)) {
  //     throw new appError(
  //       "Invalid family ID.",
  //       statusCode.BAD_REQUEST
  //     );
  //   }

  //   // Confirm that the family exists.
  //   const family = await Families.findById(familyId)
  //     .select("leader.id members.user members.status");

  //   if (!family) {
  //     throw new appError(
  //       "Family not found.",
  //       statusCode.NOT_FOUND
  //     );
  //   }

  //   // Check whether the authenticated user is the family leader.
  //   const isLeader =
  //     String(family.leader?.id) === String(userId);

  //   // Check whether the authenticated user is an approved member.
  //   const isApprovedMember = family.members?.some((member) => {
  //     return (
  //       String(member.user) === String(userId) &&
  //       member.status === "approved"
  //     );
  //   });

  //   if (!isLeader && !isApprovedMember) {
  //     throw new appError(
  //       "You are not authorized to access this family's events.",
  //       statusCode.FORBIDDEN
  //     );
  //   }

  //   // Fetch all events belonging to this family.
  //   const events = await Family_event.find({
  //     family: familyId
  //   })
  //     .sort({
  //       startsAt: 1,
  //       createdAt: -1
  //     })
  //     .lean();

  //   return events;
  // }

  fetchFamilyEvents: async ({ familyId, userId }) => {
    // Validate required information.
    if (!familyId || !userId) {
      throw new appError(
        "Family ID and authenticated user information are required.",
        statusCode.BAD_REQUEST
      );
    }

    // Validate MongoDB ObjectId.
    if (!mongoose.Types.ObjectId.isValid(familyId)) {
      throw new appError(
        "Invalid family ID.",
        statusCode.BAD_REQUEST
      );
    }

    // Confirm that the family exists.
    const family = await Families.findById(familyId)
      .select("leader.id members.user members.status");

    if (!family) {
      throw new appError(
        "Family not found.",
        statusCode.NOT_FOUND
      );
    }

    // Check whether the authenticated user is the family leader.
    const isLeader =
      String(family.leader?.id) === String(userId);

    // Check whether the authenticated user is an approved member.
    const isApprovedMember = family.members?.some((member) => {
      return (
        String(member.user) === String(userId) &&
        member.status === "approved"
      );
    });

    if (!isLeader && !isApprovedMember) {
      throw new appError(
        "You are not authorized to access this family's events.",
        statusCode.FORBIDDEN
      );
    }

    // Fetch family events and populate the reporter's details.
    const events = await Family_event.find({
      family: familyId
    })
      .populate({
        path: "reportedBy",
        select: "name"
      })
      .sort({
        startsAt: 1,
        createdAt: -1
      })
      .lean();

    return events;
  }
};

export default familyEventServices;
