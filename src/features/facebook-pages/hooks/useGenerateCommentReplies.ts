import { useMutation } from "@tanstack/react-query";
import { FB_COMMENT_REPLY_CONSTANTS, FB_VIA_ROUTES } from "../../../constants/facebookVia.js";
import type {
  FacebookGenerateCommentReplyInput,
  FacebookGenerateCommentReplyResult,
  FacebookPost,
  FacebookPostPatch,
} from "../../../types/facebookVia.js";
import { requestFacebookViaApi } from "../services/facebookViaApi.js";

export interface GenerateCommentRepliesMutationArgs {
  viaId: string;
  postId: string;
  input: FacebookGenerateCommentReplyInput;
}

export interface ClearCommentReplySessionMutationArgs {
  viaId: string;
  postId: string;
}

// React Query mutation hook for generating and persisting AI replies to pasted fan comments on a specific post.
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

// React Query mutation hook for clearing a post's saved comment reply session in post.json.
export function useClearCommentReplySession() {
  return useMutation<FacebookPost, Error, ClearCommentReplySessionMutationArgs>({
    mutationKey: FB_COMMENT_REPLY_CONSTANTS.CLEAR_MUTATION_KEY,
    mutationFn: ({ viaId, postId }) => {
      const patch: FacebookPostPatch = { commentReplySession: null };
      return requestFacebookViaApi<FacebookPost>(
        FB_VIA_ROUTES.postItem(viaId, postId),
        FB_VIA_ROUTES.METHOD_PUT,
        patch,
      );
    },
  });
}
