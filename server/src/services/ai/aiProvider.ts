export interface AiAnalysisResult {
  text: string;
  model: string;
}

export interface AiProvider {
  readonly model: string;
  analyzeTexts(texts: string[], signal?: AbortSignal): Promise<AiAnalysisResult>;
  rewriteConcise(text: string, signal?: AbortSignal): Promise<AiAnalysisResult>;
}
