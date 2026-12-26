import { useMutation } from "@tanstack/react-query";
import { FB_COMMENT_REPLY_CONSTANTS, FB_VIA_ROUTES } from "../../../constants/facebookVia.js";
import type {
  FacebookGenerateCommentReplyInput,
  FacebookGenerateCommentReplyResult,
} from "../../../types/facebookVia.js";
import { requestFacebookViaApi } from "../services/facebookViaApi.js";

export interface GenerateCommentRepliesMutationArgs {
  viaId: string;
  postId: string;
  input: FacebookGenerateCommentReplyInput;
}

// React Query mutation hook for generating AI replies to pasted fan comments on a specific post.
export function useGenerateCommentReplies() {
  return useMutation<
    FacebookGenerateCommentReplyResult,
    Error,
    GenerateCommentRepliesMutationArgs
  >({
    mutationKey: FB_COMMENT_REPLY_CONSTANTS.MUTATION_KEY,
    mutationFn: ({ viaId, postId, input }) =>
      requestFacebookViaApi<FacebookGenerateCommentReplyResult>(
        FB_VIA_ROUTES.postReplyComments(viaId, postId),
        FB_VIA_ROUTES.METHOD_POST,
        input,
      ),
  });
}
