/**
 * GitHub contribution history merged across Michał's personal and work
 * accounts. Private contributions are included as anonymous counts, as long
 * as each profile has "Include private contributions" turned on.
 */

export const CONTRIBUTION_ACCOUNTS = [
  "michalwojdylak",
  "michal-wojdylak-wttech",
] as const;

export interface ContributionYear {
  year: number;
  total: number;
  /** Contributions per day keyed by `YYYY-MM-DD`, days with zero omitted. */
  days: Record<string, number>;
}

interface ContributionDay {
  date: string;
  contributionCount: number;
}

type CalendarCollection = {
  contributionCalendar: {
    weeks: { contributionDays: ContributionDay[] }[];
  };
};

async function graphql<T>(query: string, token: string): Promise<T> {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query }),
  });
  const json = await response.json();
  if (!response.ok || json.errors) {
    throw new Error(`GitHub GraphQL failed: ${JSON.stringify(json.errors ?? json)}`);
  }
  return json.data;
}

async function fetchAccountDays(login: string, token: string) {
  const { user } = await graphql<{
    user: { contributionsCollection: { contributionYears: number[] } };
  }>(
    `query { user(login: "${login}") { contributionsCollection { contributionYears } } }`,
    token,
  );

  // One contributionsCollection may span at most a year, so alias one per year.
  const collections = user.contributionsCollection.contributionYears.map(
    (year) =>
      `y${year}: contributionsCollection(from: "${year}-01-01T00:00:00Z", to: "${year}-12-31T23:59:59Z") { contributionCalendar { weeks { contributionDays { date contributionCount } } } }`,
  );
  const calendars = await graphql<{
    user: Record<string, CalendarCollection>;
  }>(`query { user(login: "${login}") { ${collections.join(" ")} } }`, token);

  return Object.values(calendars.user).flatMap((collection) =>
    collection.contributionCalendar.weeks.flatMap((week) => week.contributionDays),
  );
}

/**
 * Returns years newest first, from the first year with any activity to the
 * current one. Returns null without a `GITHUB_TOKEN`, which hides the section.
 * Throws when any account fails: a daily revalidation then keeps serving the
 * last good page instead of caching one without the history.
 */
export async function getContributionHistory(): Promise<ContributionYear[] | null> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) return null;

  const perAccount = await Promise.all(
    CONTRIBUTION_ACCOUNTS.map((login) => fetchAccountDays(login, token)),
  );
  const days = perAccount.flat();

  const byYear = new Map<number, ContributionYear>();
  for (const { date, contributionCount } of days) {
    if (contributionCount === 0) continue;
    const year = Number(date.slice(0, 4));
    const entry = byYear.get(year) ?? { year, total: 0, days: {} };
    entry.total += contributionCount;
    entry.days[date] = (entry.days[date] ?? 0) + contributionCount;
    byYear.set(year, entry);
  }
  if (byYear.size === 0) return null;

  const firstYear = Math.min(...byYear.keys());
  const years: ContributionYear[] = [];
  for (let year = new Date().getUTCFullYear(); year >= firstYear; year--) {
    years.push(byYear.get(year) ?? { year, total: 0, days: {} });
  }
  return years;
}
