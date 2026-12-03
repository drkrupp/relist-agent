import { Suspense } from "react";
import { Inbox } from "./Inbox";

export default function MessagesPage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <Inbox />
    </Suspense>
  );
}
