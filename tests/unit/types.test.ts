import type {
  BooleanSpec,
  ExtraQueryParams,
  SignalLinkedInQuery,
  SignalMonitoringPlanDataSchemaValue,
  SignalRedditQuery,
  SignalXQuery,
  V1Api,
} from "../../src";
import {
  SignalLinkedInQuerySchema,
  SignalRedditQuerySchema,
  SignalXQuerySchema,
} from "../../src";

// Checked by `bun run typecheck`; the body never runs.
function typeChecks(api: V1Api) {
  void api.searchStories({ q: "ai", extraParams: { language: "en" } });
  void api.searchStories({ extraParams: { label: ["a", 1, true], d: null } });
  void api.activateMonitorApi({ uuid: "m", extraParams: { dryRun: true } });

  // @ts-expect-error Undeclared parameters must go through extraParams.
  void api.searchStories({ q: "ai", language: "en" });
  // @ts-expect-error Declared parameters keep their types.
  void api.searchStories({ size: "5" });
  // @ts-expect-error Extra values must be serializable as a query parameter.
  void api.searchStories({ extraParams: { nested: { a: 1 } } });

  const extra: ExtraQueryParams = { a: undefined };
  void extra;

  const field = {} as SignalMonitoringPlanDataSchemaValue;
  if (field.type === "ENUM") {
    field.values satisfies string[];
  }
  if (field.type === "ARRAY") {
    field.element.type satisfies Exclude<
      SignalMonitoringPlanDataSchemaValue["type"],
      "ARRAY"
    >;
    // @ts-expect-error Arrays cannot contain arrays.
    field.element.type satisfies "ARRAY";
  }

  // @ts-expect-error ENUM requires values.
  const enumWithoutValues: SignalMonitoringPlanDataSchemaValue = {
    type: "ENUM",
  };
  void enumWithoutValues;

  // @ts-expect-error Each field spec has its own type.
  const booleanAsString: BooleanSpec = { type: "STRING" };
  void booleanAsString;

  const singleX: SignalXQuery = {
    version: "V1",
    query: "solar",
    searchType: "LATEST",
  };
  const multiX: SignalXQuery = {
    version: "V1",
    query: ["solar", "wind"],
    searchType: "TOP",
  };
  const multiLinkedIn: SignalLinkedInQuery = {
    version: "V1",
    keyword: ["OpenAI", "Anthropic"],
  };
  const multiReddit: SignalRedditQuery = {
    version: "V1",
    query: ["gpu", "tpu"],
  };
  void singleX;
  void multiX;
  void multiLinkedIn;
  void multiReddit;
}

describe("types", () => {
  it("are checked by tsc", () => {
    expect(typeChecks).toBeInstanceOf(Function);
  });

  it("parses single and multi-query social schemas", () => {
    expect(
      SignalXQuerySchema.parse({
        version: "V1",
        query: ["solar", "wind"],
        searchType: "LATEST",
      }),
    ).toEqual({
      version: "V1",
      query: ["solar", "wind"],
      searchType: "LATEST",
    });
    expect(
      SignalRedditQuerySchema.parse({
        version: "V1",
        query: "gpu",
        subreddit: "hardware",
      }),
    ).toEqual({ version: "V1", query: "gpu", subreddit: "hardware" });
    expect(
      SignalLinkedInQuerySchema.parse({
        version: "V1",
        keyword: ["OpenAI", "Anthropic"],
      }),
    ).toEqual({ version: "V1", keyword: ["OpenAI", "Anthropic"] });
    expect(
      SignalLinkedInQuerySchema.parse({
        version: "V1",
        keyword: null,
      }),
    ).toEqual({ version: "V1", keyword: null });
  });
});
