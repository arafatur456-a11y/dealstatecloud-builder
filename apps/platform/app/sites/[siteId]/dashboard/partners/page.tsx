import { ShowcasePage } from '../../../../components/dashboard/showcase-page';

export default async function Page({ params }: { params: Promise<{ siteId: string }> }) {
  return <ShowcasePage siteId={(await params).siteId} what="partners" />;
}
