import { MessageSquare, ReceiptIndianRupee, TriangleAlert, UserPlus } from "lucide-react";
import { notificationMeta } from "../../lib/notifications";

const ICONS = {
  NEW_ORDER: ReceiptIndianRupee,
  PAYMENT_FAILED: TriangleAlert,
  NEW_REVIEW: MessageSquare,
  NEW_CUSTOMER: UserPlus,
};

const NotificationIcon = ({ type, size = 16, className = "" }) => {
  const Icon = ICONS[type] || ReceiptIndianRupee;
  const meta = notificationMeta(type);

  return (
    <span
      className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${meta.bg} ${meta.accent} ${className}`}
      aria-hidden="true"
    >
      <Icon size={size} />
    </span>
  );
};

export default NotificationIcon;
