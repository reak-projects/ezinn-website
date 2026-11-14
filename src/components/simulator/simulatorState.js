import { mockReservations } from "../../data/mockReservations.js";

export const simulatorActions = {
  completeCheckIn: "reservation/complete-check-in",
  recordCheckInVerification: "reservation/record-check-in-verification",
  recordCheckInPayment: "reservation/record-check-in-payment",
  recordCheckOutPayment: "reservation/record-check-out-payment",
  completeCheckOut: "reservation/complete-check-out",
  assignRoom: "reservation/assign-room",
  issueDemoKey: "reservation/issue-demo-key",
  updateStayDates: "reservation/update-stay-dates",
  addStayExtension: "reservation/add-stay-extension",
  processStayExtension: "reservation/process-stay-extension",
  addTransaction: "transaction/add",
  updateTransaction: "transaction/update",
  createAssistanceTicket: "assistance-ticket/create",
  updateAssistanceTicket: "assistance-ticket/update-status",
  updateKioskStatus: "kiosk/update-status",
  addKioskAlert: "kiosk-alert/add",
  dismissKioskAlert: "kiosk-alert/dismiss",
};

/**
 * Demo-session state shared by guest journeys and future private simulator modules.
 * Dispatch simulatorActions with the relevant entity identifiers and values.
 */
function cloneReservation(reservation) {
  return {
    ...reservation,
    charges: reservation.charges.map((charge) => ({ ...charge })),
    checkInStatus: "not-checked-in",
    checkOutStatus: "not-checked-out",
    checkOutPaymentStatus: "not-started",
    stayExtensionStatus: "not-requested",
    roomAssignmentStatus: reservation.roomNumber ? "assigned" : "unassigned",
    guestVerificationStatus: "not-started",
    paymentStatus: "not-started",
    demoKeyStatus: "not-issued",
    extensions: [],
  };
}

// Keep demo-session data isolated and seeded from the existing fictional records.
export function createInitialSimulatorState(reservations = mockReservations) {
  const seededReservations = reservations.map(cloneReservation);

  return {
    reservations: seededReservations,
    rooms: seededReservations
      .filter((reservation) => reservation.roomNumber)
      .map((reservation) => ({
        roomNumber: reservation.roomNumber,
        roomType: reservation.roomType,
        status: "assigned",
        reservationId: reservation.confirmationNumber,
        sampleExtensionNightsAvailable: 2,
      })),
    transactions: [],
    assistanceTickets: [],
    kiosk: {
      status: "online",
      alerts: [],
    },
  };
}

function updateReservation(state, confirmationNumber, updater) {
  if (!state.reservations.some((reservation) => reservation.confirmationNumber === confirmationNumber)) {
    return state;
  }

  return {
    ...state,
    reservations: state.reservations.map((reservation) =>
      reservation.confirmationNumber === confirmationNumber ? updater(reservation) : reservation
    ),
  };
}

export function getReservationBalance(state, confirmationNumber) {
  const reservation = state.reservations.find(
    (item) => item.confirmationNumber === confirmationNumber
  );
  if (!reservation) return null;

  const folioTotal = reservation.charges.reduce((sum, charge) => sum + charge.amount, 0);
  const paidToDate = state.transactions
    .filter((transaction) =>
      transaction.reservationId === confirmationNumber
      && transaction.simulated
      && transaction.status === "simulated-approved"
    )
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const paidAmount = Math.min(paidToDate, folioTotal);

  return {
    folioTotal,
    paidAmount,
    outstandingBalance: Math.max(folioTotal - paidAmount, 0),
  };
}

export function getManagerOverview(state) {
  const reservations = state.reservations.map((reservation) => {
    const balance = getReservationBalance(state, reservation.confirmationNumber);
    const reservationStatus = reservation.checkOutStatus === "checked-out"
      ? "checked-out"
      : reservation.checkInStatus === "checked-in"
        ? "checked-in"
        : "awaiting-check-in";

    return {
      ...reservation,
      ...balance,
      reservationStatus,
    };
  });
  const isPendingTicket = (ticket) =>
    !["resolved", "closed"].includes(String(ticket.status ?? "open").toLowerCase());

  return {
    totalSampleReservations: reservations.length,
    occupiedRooms: state.rooms.filter((room) => room.status === "occupied").length,
    availableRooms: state.rooms.filter((room) => room.status === "available").length,
    pendingAssistanceTickets: state.assistanceTickets.filter(isPendingTicket).length,
    outstandingBalance: reservations.reduce(
      (sum, reservation) => sum + reservation.outstandingBalance,
      0
    ),
    reservations,
    rooms: state.rooms,
    transactions: state.transactions,
    assistanceTickets: state.assistanceTickets,
    kiosk: state.kiosk,
  };
}

export function calculateExtendedDepartureDate(checkOut, additionalNights) {
  if (
    typeof checkOut !== "string"
    || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)
    || !Number.isInteger(additionalNights)
    || additionalNights < 1
  ) {
    return null;
  }

  const date = new Date(`${checkOut}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== checkOut) {
    return null;
  }
  date.setUTCDate(date.getUTCDate() + additionalNights);
  return date.toISOString().slice(0, 10);
}

export function getStayExtensionAvailability(state, confirmationNumber, additionalNights) {
  const reservation = state.reservations.find(
    (item) => item.confirmationNumber === confirmationNumber
  );
  const room = state.rooms.find((item) => item.roomNumber === reservation?.roomNumber);
  const confirmedNights = reservation?.extensions
    .filter((extension) => extension.status === "confirmed")
    .reduce((sum, extension) => sum + extension.additionalNights, 0) ?? 0;
  const remainingSampleNights = Math.max(
    (room?.sampleExtensionNightsAvailable ?? 0) - confirmedNights,
    0
  );
  const validRequest = Number.isInteger(additionalNights) && additionalNights >= 1;
  const newCheckOut = reservation && validRequest
    ? calculateExtendedDepartureDate(reservation.checkOut, additionalNights)
    : null;
  const conflictsWithAnotherSampleStay = Boolean(reservation && newCheckOut && state.reservations.some(
    (other) =>
      other.confirmationNumber !== confirmationNumber
      && other.roomNumber === reservation.roomNumber
      && other.checkOutStatus !== "checked-out"
      && other.checkIn < newCheckOut
      && other.checkOut > reservation.checkOut
  ));
  const available = Boolean(
    reservation
    && room
    && reservation.checkOutStatus !== "checked-out"
    && reservation.roomAssignmentStatus === "assigned"
    && validRequest
    && additionalNights <= remainingSampleNights
    && newCheckOut
    && !conflictsWithAnotherSampleStay
  );

  return {
    available,
    newCheckOut,
    remainingSampleNights,
    requestedNights: additionalNights,
  };
}

export function calculateStayExtensionCharge(reservation, additionalNights) {
  if (!reservation || !Number.isInteger(additionalNights) || additionalNights < 1) {
    return null;
  }

  const roomCharge = reservation.charges.find((charge) =>
    charge.description.startsWith(`${reservation.roomType} · `)
    && / · \d+ nights?$/.test(charge.description)
  );
  if (!roomCharge) return null;

  const nightCount = Number(roomCharge.description.match(/ · (\d+) nights?$/)?.[1]);
  if (!Number.isInteger(nightCount) || nightCount <= 0) return null;

  const nightlyRate = roomCharge.amount / nightCount;
  const amount = nightlyRate * additionalNights;
  return Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) / 100 : null;
}

export function getNextAssistanceTicketId(tickets) {
  const existingIds = new Set(tickets.map((ticket) => ticket.id));
  let sequence = 1;
  let id = `EZH-${String(sequence).padStart(4, "0")}`;

  while (existingIds.has(id)) {
    sequence += 1;
    id = `EZH-${String(sequence).padStart(4, "0")}`;
  }

  return id;
}

export function simulatorReducer(state, action) {
  switch (action.type) {
    case simulatorActions.completeCheckIn:
    {
      const reservation = state.reservations.find(
        (item) => item.confirmationNumber === action.confirmationNumber
      );
      if (
        !reservation
        || reservation.guestVerificationStatus !== "simulated-verified"
        || reservation.paymentStatus !== "simulated-approved"
        || reservation.roomAssignmentStatus !== "assigned"
        || reservation.demoKeyStatus !== "simulated-issued"
      ) {
        return state;
      }

      const nextState = updateReservation(state, action.confirmationNumber, (reservation) => ({
        ...reservation,
        checkInStatus: "checked-in",
      }));
      if (nextState === state) return state;

      return {
        ...nextState,
        rooms: nextState.rooms.map((room) =>
          room.reservationId === action.confirmationNumber ? { ...room, status: "occupied" } : room
        ),
      };
    }

    case simulatorActions.recordCheckInVerification:
      return updateReservation(state, action.confirmationNumber, (reservation) =>
        reservation.checkInStatus === "checked-in"
          ? reservation
          : { ...reservation, guestVerificationStatus: "simulated-verified" }
      );

    case simulatorActions.recordCheckInPayment: {
      const reservation = state.reservations.find(
        (item) => item.confirmationNumber === action.confirmationNumber
      );
      const outcomes = {
        approved: "simulated-approved",
        declined: "simulated-declined",
        assisted: "assistance-requested",
      };
      const status = outcomes[action.outcome];
      if (
        !reservation
        || reservation.guestVerificationStatus !== "simulated-verified"
        || reservation.checkInStatus === "checked-in"
        || !status
        || !action.method
        || !Number.isFinite(action.amount)
        || action.amount < 0
      ) {
        return state;
      }

      const transactionNumber = state.transactions.length + 1;
      return {
        ...updateReservation(state, action.confirmationNumber, (item) => ({
          ...item,
          paymentStatus: status,
        })),
        transactions: [
          ...state.transactions,
          {
            id: action.id ?? `demo-transaction-${transactionNumber}`,
            reservationId: action.confirmationNumber,
            type: "check-in",
            method: action.method,
            amount: action.amount,
            status,
            simulated: true,
          },
        ],
      };
    }

    case simulatorActions.recordCheckOutPayment: {
      const reservation = state.reservations.find(
        (item) => item.confirmationNumber === action.confirmationNumber
      );
      const balance = getReservationBalance(state, action.confirmationNumber);
      const outcomes = {
        approved: "simulated-approved",
        declined: "simulated-declined",
        assisted: "assistance-requested",
      };
      const status = outcomes[action.outcome];
      if (
        !reservation
        || reservation.checkOutStatus === "checked-out"
        || !balance
        || balance.outstandingBalance <= 0
        || !status
        || !["card", "wallet"].includes(action.method)
        || !Number.isFinite(action.amount)
        || action.amount <= 0
        || action.amount > balance.outstandingBalance
      ) {
        return state;
      }

      const transactionNumber = state.transactions.length + 1;
      const nextState = updateReservation(state, action.confirmationNumber, (item) => ({
        ...item,
        checkOutPaymentStatus: status,
      }));

      return {
        ...nextState,
        transactions: [
          ...state.transactions,
          {
            id: action.id ?? `demo-transaction-${transactionNumber}`,
            reservationId: action.confirmationNumber,
            type: "check-out",
            method: action.method,
            amount: action.amount,
            status,
            simulated: true,
          },
        ],
      };
    }

    case simulatorActions.completeCheckOut: {
      const reservation = state.reservations.find(
        (item) => item.confirmationNumber === action.confirmationNumber
      );
      const balance = getReservationBalance(state, action.confirmationNumber);
      if (
        !reservation
        || reservation.checkOutStatus === "checked-out"
        || !balance
        || balance.outstandingBalance > 0
      ) {
        return state;
      }

      const nextState = updateReservation(state, action.confirmationNumber, (reservation) => ({
        ...reservation,
        checkOutStatus: "checked-out",
        roomAssignmentStatus: "unassigned",
      }));
      if (nextState === state) return state;

      return {
        ...nextState,
        rooms: nextState.rooms.map((room) =>
          room.reservationId === action.confirmationNumber
            ? { ...room, status: "available", reservationId: null }
            : room
        ),
      };
    }

    case simulatorActions.assignRoom: {
      const reservation = state.reservations.find(
        (item) => item.confirmationNumber === action.confirmationNumber
      );
      if (!reservation || !action.roomNumber) return state;
      const assignedRoom = state.rooms.find((room) => room.roomNumber === action.roomNumber);
      if (
        assignedRoom
        && assignedRoom.reservationId !== action.confirmationNumber
        && assignedRoom.status !== "available"
      ) {
        return state;
      }

      const updatedState = updateReservation(state, action.confirmationNumber, (item) => ({
        ...item,
        roomNumber: action.roomNumber,
        roomType: action.roomType ?? item.roomType,
        roomAssignmentStatus: "assigned",
      }));
      const roomsWithPreviousAssignmentReleased = updatedState.rooms.map((room) =>
        room.reservationId === action.confirmationNumber && room.roomNumber !== action.roomNumber
          ? { ...room, status: "available", reservationId: null }
          : room
      );
      const targetRoomExists = roomsWithPreviousAssignmentReleased.some(
        (room) => room.roomNumber === action.roomNumber
      );

      return {
        ...updatedState,
        rooms: targetRoomExists
          ? roomsWithPreviousAssignmentReleased.map((room) =>
            room.roomNumber === action.roomNumber
              ? {
                ...room,
                roomType: action.roomType ?? reservation.roomType,
                status: "assigned",
                reservationId: action.confirmationNumber,
              }
              : room
          )
          : [
            ...roomsWithPreviousAssignmentReleased,
            {
              roomNumber: action.roomNumber,
              roomType: action.roomType ?? reservation.roomType,
              status: "assigned",
              reservationId: action.confirmationNumber,
            },
          ],
      };
    }

    case simulatorActions.issueDemoKey: {
      const reservation = state.reservations.find(
        (item) => item.confirmationNumber === action.confirmationNumber
      );
      if (
        !reservation
        || reservation.guestVerificationStatus !== "simulated-verified"
        || reservation.roomAssignmentStatus !== "assigned"
        || reservation.paymentStatus !== "simulated-approved"
      ) {
        return state;
      }

      return updateReservation(state, action.confirmationNumber, (item) => ({
        ...item,
        demoKeyStatus: "simulated-issued",
      }));
    }

    case simulatorActions.updateStayDates:
      return updateReservation(state, action.confirmationNumber, (reservation) => ({
        ...reservation,
        checkOut: action.checkOut,
      }));

    case simulatorActions.addStayExtension:
      return updateReservation(state, action.confirmationNumber, (reservation) => ({
        ...reservation,
        extensions: [...reservation.extensions, { ...action.extension }],
      }));

    case simulatorActions.processStayExtension: {
      const reservation = state.reservations.find(
        (item) => item.confirmationNumber === action.confirmationNumber
      );
      const availability = getStayExtensionAvailability(
        state,
        action.confirmationNumber,
        action.additionalNights
      );
      const amount = reservation
        ? calculateStayExtensionCharge(reservation, action.additionalNights)
        : null;
      const outcomes = {
        approved: "simulated-approved",
        declined: "simulated-declined",
        assisted: "assistance-requested",
      };
      const status = outcomes[action.outcome];
      if (
        !reservation
        || !availability.available
        || !availability.newCheckOut
        || !status
        || !["card", "wallet"].includes(action.method)
        || !Number.isFinite(amount)
        || amount <= 0
      ) {
        return state;
      }

      const transactionNumber = state.transactions.length + 1;
      const transactionId = action.id ?? `demo-transaction-${transactionNumber}`;
      const transaction = {
        id: transactionId,
        reservationId: action.confirmationNumber,
        type: "stay-extension",
        method: action.method,
        amount,
        status,
        simulated: true,
      };

      if (action.outcome !== "approved") {
        return {
          ...updateReservation(state, action.confirmationNumber, (item) => ({
            ...item,
            stayExtensionStatus: action.outcome === "declined"
              ? "payment-declined"
              : "assistance-requested",
          })),
          transactions: [...state.transactions, transaction],
        };
      }

      const extension = {
        id: `${action.confirmationNumber}-extension-${reservation.extensions.length + 1}`,
        additionalNights: action.additionalNights,
        previousCheckOut: reservation.checkOut,
        newCheckOut: availability.newCheckOut,
        amount,
        status: "confirmed",
        paymentTransactionId: transactionId,
        simulated: true,
      };
      const nextState = updateReservation(state, action.confirmationNumber, (item) => ({
        ...item,
        checkOut: availability.newCheckOut,
        stayExtensionStatus: "confirmed",
        charges: [
          ...item.charges,
          {
            description: `${item.roomType} · ${action.additionalNights} additional ${action.additionalNights === 1 ? "night" : "nights"}`,
            amount,
          },
        ],
        extensions: [...item.extensions, extension],
      }));

      return {
        ...nextState,
        transactions: [...state.transactions, transaction],
      };
    }

    case simulatorActions.addTransaction: {
      const transactionNumber = state.transactions.length + 1;
      return {
        ...state,
        transactions: [
          ...state.transactions,
          {
            ...action.transaction,
            id: action.transaction.id ?? `demo-transaction-${transactionNumber}`,
            status: action.transaction.status ?? "simulated-pending",
            simulated: true,
          },
        ],
      };
    }

    case simulatorActions.updateTransaction:
      return {
        ...state,
        transactions: state.transactions.map((transaction) =>
          transaction.id === action.transactionId
            ? { ...transaction, status: action.status }
            : transaction
        ),
      };

    case simulatorActions.createAssistanceTicket: {
      const ticket = action.ticket;
      const requiredFields = ["id", "reservationId", "guestName", "category", "description"];
      const validCategories = ["booking", "payment", "room-key", "other"];
      if (
        !ticket
        || requiredFields.some((field) => typeof ticket[field] !== "string" || !ticket[field].trim())
        || !validCategories.includes(ticket.category)
        || ticket.description.trim().length > 300
        || !state.reservations.some(
          (reservation) => reservation.confirmationNumber === ticket.reservationId
        )
        || state.assistanceTickets.some((existing) => existing.id === ticket.id)
      ) {
        return state;
      }

      return {
        ...state,
        assistanceTickets: [
          ...state.assistanceTickets,
          { ...ticket, status: "open", simulated: true },
        ],
      };
    }

    case simulatorActions.updateAssistanceTicket:
      return {
        ...state,
        assistanceTickets: state.assistanceTickets.map((ticket) =>
          ticket.id === action.ticketId ? { ...ticket, status: action.status } : ticket
        ),
      };

    case simulatorActions.updateKioskStatus:
      return {
        ...state,
        kiosk: { ...state.kiosk, status: action.status },
      };

    case simulatorActions.addKioskAlert:
      if (state.kiosk.alerts.some((alert) => alert.id === action.alert.id)) return state;
      return {
        ...state,
        kiosk: {
          ...state.kiosk,
          alerts: [...state.kiosk.alerts, { ...action.alert }],
        },
      };

    case simulatorActions.dismissKioskAlert:
      return {
        ...state,
        kiosk: {
          ...state.kiosk,
          alerts: state.kiosk.alerts.filter((alert) => alert.id !== action.alertId),
        },
      };

    default:
      return state;
  }
}
