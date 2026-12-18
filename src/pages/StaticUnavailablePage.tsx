import { EmptyState } from '../components/EmptyState';

export function StaticUnavailablePage({ section }: { section: string }) {
  return <div className="container inner-page" role="status">
    <EmptyState
      title={`${section} is not available yet`}
      text="This public preview shows the artifact catalog and stories. Accounts, trading and live community features need the Backend and are currently unavailable."
      href="/markets/fantasy"
      action="Explore artifacts"
    />
  </div>;
}
