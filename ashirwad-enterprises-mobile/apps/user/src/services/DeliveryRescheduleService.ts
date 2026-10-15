import { Order } from '@ashirwad/types';
import { pushNotificationService } from './PushNotificationService';

export interface DeliveryDeadline {
  timestamp: number;
  date: Date;
  dateFormatted: string; // e.g. "10 Oct"
  timeFormatted: string; // e.g. "6:00 PM"
  fullFormatted: string; // e.g. "10 Oct, 6:00 PM"
  weekdayFormatted: string; // e.g. "Sat, 10 Oct, 6:00 PM"
  isoString: string;
}

export interface DeliveryRevision {
  revisionNumber: number;
  label: string; // "First Revised Delivery", "Second Revised Delivery", etc.
  previousDeadline: DeliveryDeadline;
  revisedDeadline: DeliveryDeadline;
  revisedAt: string; // ISO string when deadline was exceeded/revised
  reason: string;
  apologyMessage: string;
  isCurrent: boolean;
  deltaDays: number;
}

export interface DeliveryScheduleResult {
  orderId: string;
  orderRef: string;
  shippingMethod: 'standard' | 'express' | 'pickup';
  methodLabel: string;
  isDelivered: boolean;
  isCancelled: boolean;
  deliveredAt: string | null;
  deliveredDetails?: {
    date: string;
    time: string;
    full: string;
  };
  originalEstimate: DeliveryDeadline;
  currentEstimate: DeliveryDeadline;
  isRescheduled: boolean;
  revisionCount: number;
  revisions: DeliveryRevision[];
  latestApologyMessage: string | null;
  statusBadge: {
    text: string;
    bg: string;
    border: string;
    color: string;
  };
}

/**
 * In-memory registry to ensure each revision notification is sent exactly once per session/device.
 */
const notifiedRevisionsSet = new Set<string>();

/**
 * Format a Date object into standardized, customer-friendly strings
 * Example: "10 Oct, 6:00 PM"
 */
export function formatDeadlineDetails(date: Date): DeliveryDeadline {
  const dateFormatted = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });

  const weekdayFormatted = date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const timeFormatted = date
    .toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    .toUpperCase();

  return {
    timestamp: date.getTime(),
    date,
    dateFormatted,
    timeFormatted,
    fullFormatted: `${dateFormatted}, ${timeFormatted}`,
    weekdayFormatted: `${weekdayFormatted}, ${timeFormatted}`,
    isoString: date.toISOString(),
  };
}

/**
 * Number to ordinal words (1 -> "First", 2 -> "Second", etc.)
 */
function getOrdinalWord(n: number): string {
  const ordinals = [
    'Original',
    'First',
    'Second',
    'Third',
    'Fourth',
    'Fifth',
    'Sixth',
    'Seventh',
    'Eighth',
    'Ninth',
    'Tenth',
    'Eleventh',
    'Twelfth',
    'Thirteenth',
    'Fourteenth',
    'Fifteenth',
  ];
  return ordinals[n] || `${n}th`;
}

class DeliveryRescheduleManager {
  /**
   * Calculate original estimated delivery date and time.
   * Standard Delivery:
   *   - Defaults to order created_at + 4 days, at 6:00 PM.
   * Express Delivery:
   *   - Ordered before 12:00 PM noon -> Same day by 8:00 PM.
   *   - Ordered at or after 12:00 PM noon -> Next day by 8:00 PM.
   * Depot Self-Pickup:
   *   - Ordered before 5:00 PM -> Today by 9:00 PM.
   *   - Ordered at or after 5:00 PM -> Next day by 9:00 PM.
   */
  calculateOriginalEstimate(
    order: Partial<Order> & { created_at?: string; metadata?: any; pickup_order?: boolean },
    isExpress: boolean,
    isPickup: boolean
  ): DeliveryDeadline {
    // Check if order already has an explicitly stored original delivery date
    const storedOriginal =
      order.metadata?.original_estimated_delivery ||
      (order as any).original_estimated_delivery ||
      order.metadata?.estimated_delivery;

    if (storedOriginal) {
      const parsed = new Date(storedOriginal);
      if (!isNaN(parsed.getTime())) {
        return formatDeadlineDetails(parsed);
      }
    }

    const createdDate = order.created_at ? new Date(order.created_at) : new Date();
    const targetDate = new Date(createdDate);

    if (isPickup) {
      const orderHour = createdDate.getHours();
      if (orderHour >= 17) {
        targetDate.setDate(targetDate.getDate() + 1);
      }
      targetDate.setHours(21, 0, 0, 0); // 9:00 PM
      return formatDeadlineDetails(targetDate);
    }

    if (isExpress) {
      // Express Delivery Rule:
      // Same-day by 8:00 PM if placed before 12:00 PM noon, else next-day by 8:00 PM
      const orderHour = createdDate.getHours();
      if (orderHour >= 12) {
        targetDate.setDate(targetDate.getDate() + 1);
      }
      targetDate.setHours(20, 0, 0, 0); // 8:00 PM
      return formatDeadlineDetails(targetDate);
    }

    // Standard Delivery Rule:
    // 3–5 business days -> +4 days at 6:00 PM
    targetDate.setDate(targetDate.getDate() + 4);
    targetDate.setHours(18, 0, 0, 0); // 6:00 PM
    return formatDeadlineDetails(targetDate);
  }

  /**
   * Main Calculation Engine:
   * Computes original estimate, detects if deadline has been exceeded,
   * calculates continuous chain of revised deadlines, and generates apology notices.
   * 
   * Standard Delivery Rules:
   *   - Revised deadline = latest active/revised delivery date + 2 days (same time).
   * Express Delivery Rules:
   *   - Revised deadline = next day at 9:00 PM.
   * 
   * Strict Rules:
   *   - Original estimate is permanently preserved and NEVER overwritten.
   *   - All revisions are stored separately in chronological order.
   *   - Continuous monitoring repeats until order status is Delivered.
   *   - When Delivered, rescheduling stops and full timeline is preserved for user audit.
   */
  computeDeliverySchedule(
    order: Partial<Order> & {
      id?: string;
      created_at?: string;
      delivery_status?: string;
      status?: string;
      delivered_at?: string;
      updated_at?: string;
      pickup_order?: boolean;
      shipping_method?: any;
      shipping_fee?: number;
      metadata?: any;
    },
    currentTime: Date = new Date()
  ): DeliveryScheduleResult {
    const orderId = order.id || 'TEMP_ORD';
    const orderRef = `PEP-ORD-${orderId.slice(0, 8).toUpperCase()}`;

    const isPickup =
      Boolean(order.pickup_order) ||
      String(order.shipping_method || '').toLowerCase() === 'pickup_drive';

    const isExpress =
      !isPickup &&
      (String(order.shipping_method || '').toLowerCase() === 'express' ||
        Number(order.shipping_fee || 0) > 0);

    const shippingMethod: 'standard' | 'express' | 'pickup' = isPickup
      ? 'pickup'
      : isExpress
      ? 'express'
      : 'standard';

    const methodLabel = isPickup
      ? 'Depot Self-Pickup'
      : isExpress
      ? 'Express Priority Delivery'
      : 'Standard Delivery';

    const deliveryStatus = String(order.delivery_status || '').toLowerCase().replace(/[-\s]+/g, '_');
    const orderStatus = String(order.status || '').toLowerCase();

    const isDelivered = deliveryStatus === 'delivered' || orderStatus === 'delivered';
    const isCancelled = orderStatus === 'cancelled';

    // Delivered details if delivered
    let deliveredAt: string | null = null;
    let deliveredDetails: { date: string; time: string; full: string } | undefined;

    if (isDelivered) {
      const delivRaw = order.delivered_at || order.updated_at || order.created_at;
      if (delivRaw) {
        const d = new Date(delivRaw);
        if (!isNaN(d.getTime())) {
          deliveredAt = d.toISOString();
          const dl = formatDeadlineDetails(d);
          deliveredDetails = {
            date: dl.dateFormatted,
            time: dl.timeFormatted,
            full: dl.fullFormatted,
          };
        }
      }
    }

    // 1. Calculate and lock original estimated delivery (NEVER modified)
    const originalEstimate = this.calculateOriginalEstimate(order, isExpress, isPickup);

    // 2. Determine evaluation cutoff time
    // If delivered: Stop rescheduling at the exact moment of delivery!
    // If active: evaluate against current real-time clock.
    let evalCutoffMs = currentTime.getTime();
    if (isDelivered && deliveredAt) {
      evalCutoffMs = new Date(deliveredAt).getTime();
    } else if (isCancelled) {
      const cancelRaw = order.updated_at || order.created_at;
      if (cancelRaw) evalCutoffMs = new Date(cancelRaw).getTime();
    }

    // 3. Compute continuous revisions chain
    const revisions: DeliveryRevision[] = [];
    let activeDeadlineDate = new Date(originalEstimate.timestamp);
    let previousDeadlineObj = originalEstimate;

    // Safety limit to prevent runaway loops on ancient seed data (max 15 revisions)
    const MAX_REVISIONS = 15;

    while (evalCutoffMs > activeDeadlineDate.getTime() && revisions.length < MAX_REVISIONS) {
      const revisionNumber = revisions.length + 1;
      const label = `${getOrdinalWord(revisionNumber)} Revised Delivery`;

      let nextDeadlineDate = new Date(activeDeadlineDate);

      if (isExpress) {
        // Express Rule: Move delivery deadline to NEXT DAY at 9:00 PM
        nextDeadlineDate.setDate(nextDeadlineDate.getDate() + 1);
        nextDeadlineDate.setHours(21, 0, 0, 0); // 9:00 PM
      } else if (isPickup) {
        // Pickup delay: Next day by 9:00 PM
        nextDeadlineDate.setDate(nextDeadlineDate.getDate() + 1);
        nextDeadlineDate.setHours(21, 0, 0, 0);
      } else {
        // Standard Delivery Rule: Add 2 days to the latest active/revised delivery date (same time)
        nextDeadlineDate.setDate(nextDeadlineDate.getDate() + 2);
      }

      const revisedDeadlineObj = formatDeadlineDetails(nextDeadlineDate);

      // Exact professional apology notification message prescribed by requirements
      const apologyMessage =
        `We apologize for the delay. Due to heavy traffic, increased order volume, ` +
        `unexpected delivery workload, or other operational conditions, your order could not be ` +
        `delivered within the previously estimated time. We have revised the delivery schedule. ` +
        `Your order will now be delivered by ${revisedDeadlineObj.fullFormatted}.`;

      const revisionEntry: DeliveryRevision = {
        revisionNumber,
        label,
        previousDeadline: previousDeadlineObj,
        revisedDeadline: revisedDeadlineObj,
        revisedAt: new Date(activeDeadlineDate.getTime() + 1000).toISOString(),
        reason: 'Operational conditions, traffic or volume surge',
        apologyMessage,
        isCurrent: false,
        deltaDays: isExpress ? 1 : 2,
      };

      revisions.push(revisionEntry);

      previousDeadlineObj = revisedDeadlineObj;
      activeDeadlineDate = nextDeadlineDate;

      // If already delivered and the revised deadline is >= delivered timestamp, stop!
      if (isDelivered && activeDeadlineDate.getTime() >= evalCutoffMs) {
        break;
      }
    }

    // Mark current active revision
    if (revisions.length > 0) {
      revisions[revisions.length - 1].isCurrent = true;
    }

    const isRescheduled = revisions.length > 0;
    const currentEstimate = isRescheduled
      ? revisions[revisions.length - 1].revisedDeadline
      : originalEstimate;

    const latestApologyMessage = isRescheduled
      ? revisions[revisions.length - 1].apologyMessage
      : null;

    // Status badge configuration
    let statusBadge = {
      text: 'ON SCHEDULE',
      bg: '#ECFDF5',
      border: '#A7F3D0',
      color: '#047857',
    };

    if (isDelivered) {
      statusBadge = {
        text: 'DELIVERED',
        bg: '#F0FDF4',
        border: '#86EFAC',
        color: '#15803D',
      };
    } else if (isCancelled) {
      statusBadge = {
        text: 'CANCELLED',
        bg: '#FEF2F2',
        border: '#FECACA',
        color: '#B91C1C',
      };
    } else if (isRescheduled) {
      statusBadge = {
        text: `RESCHEDULED (REV #${revisions.length})`,
        bg: '#FFF7ED',
        border: '#FDBA74',
        color: '#C2410C',
      };
    }

    return {
      orderId,
      orderRef,
      shippingMethod,
      methodLabel,
      isDelivered,
      isCancelled,
      deliveredAt,
      deliveredDetails,
      originalEstimate,
      currentEstimate,
      isRescheduled,
      revisionCount: revisions.length,
      revisions,
      latestApologyMessage,
      statusBadge,
    };
  }

  /**
   * Check and dispatch User-facing apology notifications for newly triggered revisions.
   * Strictly user-facing only; never invoked for delivery partner.
   */
  async checkAndNotifyUserReschedules(
    orders: Order[],
    currentTime: Date = new Date()
  ): Promise<void> {
    if (!Array.isArray(orders) || orders.length === 0) return;

    for (const order of orders) {
      if (!order || !order.id) continue;
      const status = String(order.status || '').toLowerCase();
      const delivStatus = String(order.delivery_status || '').toLowerCase();

      // Only active orders receive continuous delay notices
      if (status === 'delivered' || delivStatus === 'delivered' || status === 'cancelled') {
        continue;
      }

      const schedule = this.computeDeliverySchedule(order, currentTime);
      if (schedule.isRescheduled && schedule.revisions.length > 0) {
        // Check latest revision
        const latestRev = schedule.revisions[schedule.revisions.length - 1];
        const notifKey = `deliv_rev_${order.id}_#${latestRev.revisionNumber}`;

        if (!notifiedRevisionsSet.has(notifKey)) {
          notifiedRevisionsSet.add(notifKey);

          pushNotificationService.sendPushNotification({
            id: notifKey,
            title: `⏳ Delivery Rescheduled: #${order.id.slice(-8).toUpperCase()}`,
            body: latestRev.apologyMessage,
            category: 'delivery',
            data: {
              screen: 'TrackOrder',
              orderId: order.id,
              revisionNumber: latestRev.revisionNumber,
              newDeadline: latestRev.revisedDeadline.fullFormatted,
            },
          });
        }
      }
    }
  }
}

export const deliveryRescheduleService = new DeliveryRescheduleManager();
