
import mongoose from "mongoose";

const familyEventSchema = new mongoose.Schema(
  {
    family: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Families",
      required: true,
      index: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    recordType: {
      type: String,
      required: true,
      enum: ["event", "incident"],
      index: true,
    },

    eventType: {
      type: String,
      required: true,
      trim: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    category: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },

    // Store the actual scheduled date and time.
    startsAt: {
      type: Date,
      required: true,
      index: true,
    },

    endsAt: {
      type: Date,
      default: null,
    },

    // Timezone in which the event is scheduled.
    timezone: {
      type: String,
      required: true,
      default: "UTC",
    },

    venue: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },

    // Birthday-specific information.
    celebrant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    celebrantName: {
      type: String,
      trim: true,
      default: "",
    },

    ageAtEvent: {
      type: Number,
      min: 0,
      default: null,
    },

    // Incident-specific information.
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    severity: {
      type: String,
      enum: ["low", "medium", "high", "critical"],
      default: null,
    },

    resolutionDetails: {
      type: String,
      trim: true,
      default: "",
    },

    status: {
      type: String,
      enum: [
        "scheduled",
        "cancelled",
        "completed",
        "active",
        "investigating",
        "resolved",
      ],
      default: "scheduled",
      index: true,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

familyEventSchema.index({
  family: 1,
  startsAt: 1,
});

familyEventSchema.index({
  family: 1,
  recordType: 1,
  startsAt: 1,
});

export default mongoose.model("Family_event", familyEventSchema);
