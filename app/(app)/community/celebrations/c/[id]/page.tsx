import CollectionDetail from "@/components/money/CollectionDetail";

export default async function CelebrationCollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CollectionDetail id={id} backHref="/community/celebrations" />;
}
