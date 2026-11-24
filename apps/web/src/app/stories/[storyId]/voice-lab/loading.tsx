// The Voice Lab host is rendered by the story layout and is already visible while this page loads.
// A nested loading.tsx is the closest Suspense fallback for this segment, so returning null here
// stops the parent loading skeleton from showing above the host.
export default function Loading() {
  return null;
}
