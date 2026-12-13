export interface AnswerOption {
  id: string;
  text: string;
  votes: number;
}

export type AnswerOptions<T> = readonly T[] & { readonly length: 2 | 3 | 4 | 5 | 6 };
