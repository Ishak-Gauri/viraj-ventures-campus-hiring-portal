export interface ActionState {
  ok?: boolean;
  error?: string;
  message?: string;
  fields?: Record<string, string>;
}

export const initialActionState: ActionState = {};
