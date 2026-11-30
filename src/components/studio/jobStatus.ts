import { MotionJobStatus } from "../../types/studio.js";

export const isMotionJobTerminal = (status: MotionJobStatus): boolean => status === MotionJobStatus.COMPLETED || status === MotionJobStatus.ERROR || status === MotionJobStatus.CANCELLED;
