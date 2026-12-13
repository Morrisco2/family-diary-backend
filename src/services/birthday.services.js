
import Families from "../models/createFamily.model.js";
import User from "../models/user.model.js";
import appError from "../exceptions/appError.js";
import statusCode from "../constants/statusCode.js";

const birthdayServices = {
    fetchFamilyBirthdays: async ({ familyId, userId }) => {
        if (!familyId || !userId) {
            throw new appError(
                "Family ID and authenticated user information are required.",
                statusCode.BAD_REQUEST
            );
        }

        const family = await Families.findById(familyId).lean();

        if (!family) {
            throw new appError(
                "The requested family does not exist.",
                statusCode.NOT_FOUND
            );
        }

        const leaderId = String(family.leader?.id || "");

        const approvedMembers = (family.members || []).filter(
            (member) => member.status === "approved"
        );

        const isLeader = leaderId === String(userId);

        const isApprovedMember = approvedMembers.some(
            (member) => String(member.user) === String(userId)
        );

        if (!isLeader && !isApprovedMember) {
            throw new appError(
                "You are not an approved member of this family.",
                statusCode.UNAUTHORISED
            );
        }

        const memberIds = [
            family.leader?.id,
            ...approvedMembers.map((member) => member.user),
        ].filter(Boolean);

        const uniqueMemberIds = [
            ...new Set(memberIds.map((id) => String(id))),
        ];

        const members = await User.find({
            _id: { $in: uniqueMemberIds },
        })
            .select("name image dob timezone gender")
            .lean();

        if (!members.length) {
            return [];
        }

        const requestingUser = members.find(
            (member) => String(member._id) === String(userId)
        );

        const timezone = requestingUser?.timezone || "UTC";

        const getTodayInTimezone = (timezone) => {
            try {
                const parts = new Intl.DateTimeFormat("en-CA", {
                    timeZone: timezone,
                    year: "numeric",
                    month: "2-digit",
                    day: "2-digit",
                }).formatToParts(new Date());

                const values = Object.fromEntries(
                    parts.map((part) => [part.type, part.value])
                );

                return {
                    year: Number(values.year),
                    month: Number(values.month),
                    day: Number(values.day),
                };
            } catch {
                // Fallback to UTC if the saved timezone is invalid.
                const now = new Date();

                return {
                    year: now.getUTCFullYear(),
                    month: now.getUTCMonth() + 1,
                    day: now.getUTCDate(),
                };
            }
        };

        const today = getTodayInTimezone(timezone);

        // Compare calendar dates without timezone-related DST errors.
        const toUTCDate = (year, month, day) =>
            Date.UTC(year, month - 1, day);

        const todayTimestamp = toUTCDate(
            today.year,
            today.month,
            today.day
        );

        // Calculate each member's next birthday.
        const getBirthdayInfo = (dob) => {
            if (!dob) return null;

            let birthYear;
            let birthMonth;
            let birthDay;

            if (dob instanceof Date) {
                if (Number.isNaN(dob.getTime())) return null;

                birthYear = dob.getUTCFullYear();
                birthMonth = dob.getUTCMonth() + 1;
                birthDay = dob.getUTCDate();
            } else {
                // Expect date-only values in YYYY-MM-DD format.
                const match = String(dob).match(
                    /^(\d{4})-(\d{2})-(\d{2})/
                );

                if (!match) return null;

                birthYear = Number(match[1]);
                birthMonth = Number(match[2]);
                birthDay = Number(match[3]);

                const validationDate = new Date(
                    Date.UTC(birthYear, birthMonth - 1, birthDay)
                );

                if (
                    validationDate.getUTCFullYear() !== birthYear ||
                    validationDate.getUTCMonth() + 1 !== birthMonth ||
                    validationDate.getUTCDate() !== birthDay
                ) {
                    return null;
                }
            }

            if (
                birthYear < 1 ||
                birthMonth < 1 ||
                birthMonth > 12 ||
                birthDay < 1 ||
                birthDay > 31
            ) {
                return null;
            }

            let nextYear = today.year;

            // February 29 birthdays are observed on February 28
            // in non-leap years, following the existing app rule.
            const getBirthdayDay = (year) => {
                if (
                    birthMonth === 2 &&
                    birthDay === 29 &&
                    new Date(Date.UTC(year, 1, 29))
                        .getUTCDate() !== 29
                ) {
                    return 28;
                }

                return birthDay;
            };

            let nextDay = getBirthdayDay(nextYear);

            let nextBirthdayTimestamp = toUTCDate(
                nextYear,
                birthMonth,
                nextDay
            );

            // If this year's birthday has passed, use next year.
            if (nextBirthdayTimestamp < todayTimestamp) {
                nextYear += 1;
                nextDay = getBirthdayDay(nextYear);

                nextBirthdayTimestamp = toUTCDate(
                    nextYear,
                    birthMonth,
                    nextDay
                );
            }

            const daysRemaining = Math.round(
                (nextBirthdayTimestamp - todayTimestamp) /
                (24 * 60 * 60 * 1000)
            );

            const nextBirthday = [
                nextYear,
                String(birthMonth).padStart(2, "0"),
                String(nextDay).padStart(2, "0"),
            ].join("-");

            return {
                nextBirthday,
                daysRemaining,
                isToday: daysRemaining === 0,
            };
        };

        // Attach birthday information to each member.
        const sortedBirthdays = members
            .map((member) => {
                const birthdayInfo = getBirthdayInfo(member.dob);

                if (!birthdayInfo) return null;

                return {
                    _id: member._id,
                    name: member.name,
                    image: member.image || "",
                    dob: member.dob,
                    gender: member.gender,
                    ...birthdayInfo,
                };
            })
            .filter(Boolean)
            .sort(
                (a, b) =>
                    a.daysRemaining - b.daysRemaining ||
                    String(a._id).localeCompare(String(b._id))
            );

        //  Return birthdays within the next 14 days.
        const upcomingBirthdays = sortedBirthdays.filter(
            (member) => member.daysRemaining <= 14
        );

        //  If nobody qualifies, return everyone sharing
        // the closest upcoming birthday.
        if (!upcomingBirthdays.length) {
            const closestBirthday = sortedBirthdays[0];

            if (!closestBirthday) return [];

            return sortedBirthdays.filter(
                (member) =>
                    member.daysRemaining ===
                    closestBirthday.daysRemaining
            );
        }

        // Return members in ascending birthday order.
        return upcomingBirthdays;
    },
};

export default birthdayServices;
