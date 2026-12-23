"use client";

import type { ComponentProps } from "react";
import { SubmitButton } from "./Form";

/** Asks one plain-language question before a destructive action submits. */
export const ConfirmButton = ({ message, ...rest }: { message: string } & ComponentProps<typeof SubmitButton>) => <SubmitButton {...rest} confirm={message} />;
