export function gameDate(href) {
  const date = href.match(/#(?:spiel|gleis)\/(\d{4}-\d{2}-\d{2})/)?.[1];
  if (!date) throw new Error(`Could not read game date from ${href}`);
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('de-DE', {
    timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}
