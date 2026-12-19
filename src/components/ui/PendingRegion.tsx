import { LoadingRegion } from "./LoadingRegion";
import { Skeleton, type SkeletonVariant } from "./Skeleton";

/** For Solid Loading fallbacks. Reserve geometry immediately, paint after delay. */
export function PendingRegion(props: {
  variant?: SkeletonVariant;
  count?: number;
  label?: string;
}) {
  return (
    <LoadingRegion
      ready={false}
      label={props.label}
      fallback={
        <Skeleton
          decorative
          variant={props.variant ?? "row"}
          count={props.count ?? 4}
        />
      }
    />
  );
}
