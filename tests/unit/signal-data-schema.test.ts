import {
  ArraySpecSchema,
  BooleanSpecSchema,
  ComplexAllEndpointQuerySchema,
  Configuration,
  ScheduleIntervalSchema,
  SignalApiUpdateBodySchema,
  SignalEventDtoSchema,
  SignalInstagramQuerySchema,
  SignalLinkedInQueryKeywordSchema,
  SignalMonitoringPlanDataSchemaSchema,
  SignalRedditQueryQuerySchema,
  SignalXQueryQuerySchema,
  SocialQueryValueSchema,
  SummaryBodySchema,
  V1Api,
  type SignalLinkedInQueryKeyword,
  type SignalMonitoringPlanDataSchema,
  type SignalRedditQueryQuery,
  type SignalXQueryQuery,
} from "../../src";

const dataSchema: SignalMonitoringPlanDataSchema = {
  version: "V1",
  schema: {
    status: {
      type: "ENUM",
      values: ["open", "closed"],
      description: "Case status",
      nullable: false,
    },
    amount: { type: "INTEGER", min: 0, max: 10 },
    score: { type: "NUMBER", min: 0.5 },
    flag: { type: "BOOLEAN", required: false },
    published: { type: "DATE" },
    seenAt: { type: "DATETIME" },
    name: { type: "STRING" },
    link: { type: "URL" },
    tags: { type: "ARRAY", element: { type: "ENUM", values: ["a", "b"] } },
    people: {
      type: "ARRAY",
      element: {
        type: "OBJECT",
        shape: { age: { type: "INTEGER", max: 120 } },
      },
    },
    address: {
      type: "OBJECT",
      allowExtra: true,
      shape: {
        city: { type: "STRING" },
        zip: { type: "INTEGER", min: 0 },
      },
    },
  },
};

const parseField = (field: unknown) =>
  SignalMonitoringPlanDataSchemaSchema.safeParse({
    version: "V1",
    schema: { field },
  });

describe("signal monitoring data schema", () => {
  it("keeps every type-specific field when parsing", () => {
    expect(SignalMonitoringPlanDataSchemaSchema.parse(dataSchema)).toEqual(
      dataSchema,
    );
  });

  it.each([
    ["an unknown type", { type: "NOPE" }],
    ["an ENUM without values", { type: "ENUM" }],
    ["an ARRAY without element", { type: "ARRAY" }],
    ["an OBJECT without shape", { type: "OBJECT" }],
    [
      "an ARRAY nested in an ARRAY",
      { type: "ARRAY", element: { type: "ARRAY", element: { type: "URL" } } },
    ],
    [
      "an OBJECT nested in an OBJECT",
      { type: "OBJECT", shape: { inner: { type: "OBJECT", shape: {} } } },
    ],
    [
      "an ARRAY nested in an OBJECT",
      {
        type: "OBJECT",
        shape: { list: { type: "ARRAY", element: { type: "STRING" } } },
      },
    ],
  ])("rejects %s", (_, field) => {
    expect(parseField(field).success).toBe(false);
  });

  it("pins each field spec schema to its own type", () => {
    expect(BooleanSpecSchema.safeParse({ type: "BOOLEAN" }).success).toBe(true);
    expect(BooleanSpecSchema.safeParse({ type: "STRING" }).success).toBe(false);
    expect(
      ArraySpecSchema.safeParse({ type: "OBJECT", element: { type: "URL" } })
        .success,
    ).toBe(false);
  });

  it("narrows fields by type", () => {
    const status =
      SignalMonitoringPlanDataSchemaSchema.parse(dataSchema).schema.status;

    expect(status.type === "ENUM" ? status.values : undefined).toEqual([
      "open",
      "closed",
    ]);
  });

  it("sends the full data schema when creating a monitor", async () => {
    let body: unknown;
    const api = new V1Api(
      new Configuration({
        apiKey: "test-key",
        fetchApi: async (_url, init) => {
          body = JSON.parse(String(init?.body));
          return new Response("{}", {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        },
      }),
    );

    await api
      .createMonitorApi({
        signalApiCreateBody: {
          name: "Cases",
          classificationType: "EVENT",
          monitoringObjective: "Track cases",
          dataSchema,
          query: {},
        },
      })
      .catch(() => undefined);

    expect(body).toMatchObject({ dataSchema });
  });

  it("allows partial monitor PATCH updates and omits defaulted query params", async () => {
    expect(SignalApiUpdateBodySchema.parse({ name: "Renamed" })).toEqual({
      name: "Renamed",
    });

    const requests: Array<{ url: string; body?: unknown }> = [];
    const api = new V1Api(
      new Configuration({
        apiKey: "test-key",
        fetchApi: async (url, init) => {
          requests.push({
            url: String(url),
            body: init?.body ? JSON.parse(String(init.body)) : undefined,
          });
          return new Response("{}", {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        },
      }),
    );

    await api
      .updateMonitorApi({
        uuid: "00000000-0000-0000-0000-000000000001",
        signalApiUpdateBody: { name: "Renamed" },
      })
      .catch(() => undefined);
    await api.searchInstagramPosts({ keywords: ["ai"] }).catch(() => undefined);
    await api.searchXPosts({ q: "ai" }).catch(() => undefined);
    await api.getStoryCounts({ q: "ai" }).catch(() => undefined);

    expect(requests[0]?.body).toEqual({ name: "Renamed" });
    expect(new URL(requests[1]!.url).searchParams.has("matchMode")).toBe(false);
    expect(new URL(requests[1]!.url).searchParams.has("sort")).toBe(false);
    expect(new URL(requests[2]!.url).searchParams.has("searchType")).toBe(
      false,
    );
    expect(new URL(requests[3]!.url).searchParams.has("splitBy")).toBe(false);
  });

  it("handles array-of-enum fields/params, offset datetimes, Date/string inputs, and empty arrays", async () => {
    expect(
      ScheduleIntervalSchema.parse({
        scheduleType: "WEEKLY",
        days: ["MONDAY", "WEDNESDAY"],
      }).days,
    ).toEqual(["MONDAY", "WEDNESDAY"]);
    expect(
      ScheduleIntervalSchema.safeParse({
        scheduleType: "WEEKLY",
        days: "MONDAY",
      }).success,
    ).toBe(false);
    expect(
      SignalInstagramQuerySchema.parse({
        version: 1,
        searchFields: ["CAPTION", "TRANSCRIPT"],
      }).searchFields,
    ).toEqual(["CAPTION", "TRANSCRIPT"]);
    expect(
      ComplexAllEndpointQuerySchema.parse({ qfield: ["title", "content"] })
        .qfield,
    ).toEqual(["title", "content"]);
    expect(
      SummaryBodySchema.parse({ summarizeFields: ["TITLE", "SUMMARY"] })
        .summarizeFields,
    ).toEqual(["TITLE", "SUMMARY"]);

    // Offset timestamps (non-Z) parse into Date on response schemas
    const parsedEvent = SignalEventDtoSchema.parse({
      createdAt: "2026-01-01T12:00:00+02:00",
      eventDate: "2026-01-01T10:00:00-05:00",
      data: { url: "https://example.com", count: 3, tags: ["a"] },
    });
    expect(parsedEvent.createdAt?.toISOString()).toBe(
      "2026-01-01T10:00:00.000Z",
    );
    expect(parsedEvent.eventDate?.toISOString()).toBe(
      "2026-01-01T15:00:00.000Z",
    );

    const requests: Array<{ url: string; body?: unknown }> = [];
    const api = new V1Api(
      new Configuration({
        apiKey: "test-key",
        fetchApi: async (url, init) => {
          requests.push({
            url: String(url),
            body: init?.body ? JSON.parse(String(init.body)) : undefined,
          });
          return new Response("{}", {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        },
      }),
    );

    await api
      .listMonitorsApi({
        sortBy: "createdAt",
        sortOrder: "desc",
        status: ["ACTIVE", "STOPPED"],
      })
      .catch(() => undefined);
    await api
      .searchInstagramPosts({
        keywords: ["ai"],
        searchFields: ["CAPTION", "HASHTAGS"],
      })
      .catch(() => undefined);
    await api
      .searchArticles({
        from: "2026-01-01T12:00:00+02:00",
        source: [],
      })
      .catch(() => undefined);
    await api.searchArticles({ source: [] }).catch(() => undefined);
    await api
      .vectorSearchArticles({
        articleSearchParams: {
          prompt: "ai",
          pubDateFrom: new Date("2026-01-01T00:00:00Z"),
        },
      })
      .catch(() => undefined);

    expect(new URL(requests[0]!.url).searchParams.getAll("status")).toEqual([
      "ACTIVE",
      "STOPPED",
    ]);
    expect(
      new URL(requests[1]!.url).searchParams.getAll("searchFields"),
    ).toEqual(["CAPTION", "HASHTAGS"]);
    const articlesUrl = new URL(requests[2]!.url);
    expect(articlesUrl.searchParams.get("from")).toBe(
      "2026-01-01T10:00:00.000Z",
    );
    expect(articlesUrl.searchParams.has("source")).toBe(false);
    expect(requests[3]!.url).toBe("https://api.perigon.io/v1/articles/all");
    expect(requests[4]!.body).toMatchObject({
      prompt: "ai",
      pubDateFrom: "2026-01-01T00:00:00.000Z",
    });
  });

  it("preserves deprecated social query schema and type aliases", () => {
    const linkedIn: SignalLinkedInQueryKeyword = "ai";
    const reddit: SignalRedditQueryQuery = ["ai", "ml"];
    const x: SignalXQueryQuery = "perigon";

    expect(SignalLinkedInQueryKeywordSchema).toBe(SocialQueryValueSchema);
    expect(SignalRedditQueryQuerySchema).toBe(SocialQueryValueSchema);
    expect(SignalXQueryQuerySchema).toBe(SocialQueryValueSchema);

    expect(SignalLinkedInQueryKeywordSchema.parse(linkedIn)).toBe("ai");
    expect(SignalRedditQueryQuerySchema.parse(reddit)).toEqual(["ai", "ml"]);
    expect(SignalXQueryQuerySchema.parse(x)).toBe("perigon");
  });
});
