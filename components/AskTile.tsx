"use client";

import { Icon } from "./Icon";
import { openTutor } from "./TutorPanel";

/** Quick access tile that opens the one AI Tutor panel. */
export const AskTile = () => <button type="button" onClick={() => openTutor()}><i><Icon name="bot" size={22} /></i><b>AI Tutor</b><small>Answers with the source</small></button>;
