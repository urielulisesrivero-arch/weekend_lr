import { UnsubscribeForm } from "@/features/news/components/unsubscribe-form";

// Asks before doing anything, because some email services open every link to check it.
export default async function UnsubscribePage({ searchParams }: PageProps<"/unsubscribe">) {
  const { token } = await searchParams;
  return (
    <>
      <h1>Dejar de recibir novedades</h1>
      <UnsubscribeForm token={typeof token === "string" ? token : ""} />
    </>
  );
}
