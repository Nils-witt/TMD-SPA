import { memo, Suspense } from 'react';
import { onScreen } from '@/api/screenMode';
import { hasPermission, useIsAdmin, useSession } from '@/app/session';
import ErrorBoundary from '@/components/ErrorBoundary';
import Spinner from '@/components/Spinner';
import { EmptyState } from './shared/WidgetStates';
import type { Widget } from './widget';
import { resolveOptions, type WidgetOptionValues } from './widgetOptions';

// Memoized so that moving its frame or window does not render the widget again.
function WidgetContent({ widget, options }: { widget: Widget; options?: WidgetOptionValues }) {
  const admin = useIsAdmin();
  const { principal } = useSession();
  if (onScreen() && !widget.screen) {
    return <EmptyState>{widget.name} is not available on screens.</EmptyState>;
  }
  if (widget.adminOnly && !admin) {
    return <EmptyState>Only administrators can use this widget.</EmptyState>;
  }
  if (widget.permission && !hasPermission(principal, widget.permission)) {
    if (onScreen()) {
      return <EmptyState>{widget.name}: not switched on for this screen.</EmptyState>;
    }
    return (
      <EmptyState>
        This widget needs the permission {widget.permission}. Switch to a user function that grants
        it, or ask an administrator.
      </EmptyState>
    );
  }
  return (
    <ErrorBoundary what="widget">
      <Suspense fallback={<Spinner compact />}>
        <widget.Component options={resolveOptions(widget.options, options)} />
      </Suspense>
    </ErrorBoundary>
  );
}

export default memo(WidgetContent);
