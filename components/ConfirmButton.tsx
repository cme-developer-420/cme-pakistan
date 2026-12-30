"use client";

import type { ComponentProps } from "react";
import { SubmitButton, type Question } from "./Form";

/** Says in a box of the site what will happen, and acts only after the second press. */
export const ConfirmButton = ({ ask, ...rest }: { ask: Question } & ComponentProps<typeof SubmitButton>) => <SubmitButton {...rest} confirm={ask} />;
