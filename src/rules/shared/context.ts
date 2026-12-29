import { createContext, useContext, type Dispatch, type SetStateAction } from 'react';
import type { InputView } from '../../rule-kit/shared/actions';
import type { Choice } from '../../rule-kit/shared/tools';
import type { ProgramSession } from '../../rule-kit/session';

export interface CommonInputs {
  session: ProgramSession;
  view?: InputView;
  english: boolean;
  problem: boolean;
  preview: boolean;
  choice: Choice;
  setChoice: Dispatch<SetStateAction<Choice>>;
  answer: number;
  setAnswer: (answer: number) => void;
  erase: boolean;
  setErase: (erase: boolean) => void;
  invalid: boolean;
  reject: (invalid: boolean) => void;
}
export const InputsContext = createContext<CommonInputs | null>(null);
export const useInputs = () => useContext(InputsContext);
