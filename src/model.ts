import type { Api, Model } from "@earendil-works/pi-ai";

export const QUIZME_MODEL = "cerebras/zai-glm-4.7"; // [tag:quizme_model_spec_format]

type QuizmeModelAuth =
  | {
      ok: true;
      apiKey?: string;
      headers?: Record<string, string>;
      env?: Record<string, string>;
    }
  | {
      ok: false;
    };

type QuizmeModelRegistry = {
  find: (provider: string, modelId: string) => Model<Api> | undefined;
  getApiKeyAndHeaders: (model: Model<Api>) => Promise<QuizmeModelAuth>;
};

type QuizmeModelInfo = {
  model: Model<Api>;
  apiKey?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
};

type QuizmeRequestAuth = Pick<QuizmeModelInfo, "apiKey" | "headers" | "env">;

type ModelSpec = {
  provider: string;
  modelId: string;
};

const parseModelSpec = (spec: string): ModelSpec | undefined => {
  const [provider, ...rest] = spec.split("/"); // [ref:quizme_model_spec_format]
  if (!provider || rest.length === 0) {
    return undefined;
  }

  return { provider, modelId: rest.join("/") };
};

const resolveQuizmeModel = (
  modelRegistry: QuizmeModelRegistry,
): Model<Api> | undefined => {
  const spec = parseModelSpec(QUIZME_MODEL);
  if (!spec) {
    return undefined;
  }

  return modelRegistry.find(spec.provider, spec.modelId);
};

const toQuizmeRequestAuth = (
  auth: QuizmeModelAuth,
): QuizmeRequestAuth | undefined => {
  if (!auth.ok || (!auth.apiKey && !auth.headers && !auth.env)) {
    return undefined;
  }

  return {
    ...(auth.apiKey ? { apiKey: auth.apiKey } : {}),
    ...(auth.headers ? { headers: auth.headers } : {}),
    ...(auth.env ? { env: auth.env } : {}),
  };
};

const getAuthForModel = async (
  modelRegistry: QuizmeModelRegistry,
  model: Model<Api>,
): Promise<QuizmeRequestAuth | undefined> => {
  return toQuizmeRequestAuth(await modelRegistry.getApiKeyAndHeaders(model));
};

export const getQuizmeModelInfo = async (
  modelRegistry: QuizmeModelRegistry,
  activeModel: Model<Api> | undefined,
): Promise<QuizmeModelInfo | undefined> => {
  const quizModel = resolveQuizmeModel(modelRegistry);
  if (quizModel) {
    const quizAuth = await getAuthForModel(modelRegistry, quizModel);
    if (quizAuth) {
      return { model: quizModel, ...quizAuth };
    }
  }

  if (!activeModel) {
    return undefined;
  }

  const activeAuth = await getAuthForModel(modelRegistry, activeModel);
  if (!activeAuth) {
    return undefined;
  }

  return { model: activeModel, ...activeAuth };
};
