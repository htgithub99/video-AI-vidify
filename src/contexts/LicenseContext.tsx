import { SOURCE_TEMPLATE_DEFAULT_KEY, SOURCE_TEXT_LICENSE_KEY, SOURCE_TEXT_MESSAGE } from "../constants/sourceText";
import React, { createContext, useContext, useState, ReactNode, useCallback, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { API_ROUTES } from "../constants/apiRoutes";
import { LOADING_CONFIG, SecurityConstants, LicenseStatus, SecurityMessages, REFACTOR_CONSTANTS, PlanType, getClientEnvironmentLicenseKey } from "../constants";
import _ from "lodash";
import { clearBrowserLicenseSession } from "../lib/licenseSession";
import { holdInitialAppLoading, isInitialAppLoadingActive, releaseInitialAppLoading } from "../lib/appStartupGate";
import { jsonUtils } from "../lib/json";
import { storageUtils } from "../lib/storage";
interface LicenseInfo {
  status: LicenseStatus;
  plan_type: string;
  usage: { video: number; image: number; voice: number };
  limits: { video: number; image: number; voice: number; unlimited: boolean };
}
interface LicenseContextType {
  licenseKey: string | null;
  licenseInfo: LicenseInfo | null;
  isLoading: boolean;
  isInitialReady: boolean;
  activateLicense: (key: string) => Promise<boolean | string>;
  logoutLicense: () => void;
  refetchLicense: () => void;
}
const LicenseContext = createContext<LicenseContextType | undefined>(undefined);
const createDefaultProLicenseInfo = (): LicenseInfo => ({ status: LicenseStatus.ACTIVE, plan_type: PlanType.PRO_LIFETIME, usage: { video: SecurityConstants.ZERO, image: SecurityConstants.ZERO, voice: SecurityConstants.ZERO }, limits: { video: SecurityConstants.ZERO, image: SecurityConstants.ZERO, voice: SecurityConstants.ZERO, unlimited: true } });
const isRecognizedEnvironmentKey = (key: string | null): boolean => {
  if (_.isEmpty(key)) return false;
  return _.includes([SecurityConstants.DEFAULT_LICENSE_KEY, getClientEnvironmentLicenseKey()], key);
};
const resolveInitialLicenseKey = (): string | null => {
  const envKey = getClientEnvironmentLicenseKey();
  if (!_.isEmpty(envKey)) {
    storageUtils.set(SecurityConstants.LOCAL_STORAGE_LICENSE_KEY, envKey);
    return envKey;
  }
  const stored = storageUtils.get(SecurityConstants.LOCAL_STORAGE_LICENSE_KEY);
  if (!_.isEmpty(stored)) return _.trim(stored);
  if (!_.isEmpty(SecurityConstants.DEFAULT_LICENSE_KEY)) {
    storageUtils.set(SecurityConstants.LOCAL_STORAGE_LICENSE_KEY, SecurityConstants.DEFAULT_LICENSE_KEY);
    return SecurityConstants.DEFAULT_LICENSE_KEY;
  }
  return null;
};
const requestLicenseValidationApi = async (key: string) => {
  const response = await fetch(API_ROUTES.LICENSE_VALIDATE, {
    method: REFACTOR_CONSTANTS.LICENSE_METHOD_POST,
    headers: { [REFACTOR_CONSTANTS.LICENSE_HEADER_CONTENT_TYPE]: REFACTOR_CONSTANTS.LICENSE_VALUE_APPLICATION_JSON },
    body: jsonUtils.safeStringify({ [REFACTOR_CONSTANTS.LICENSE_KEY_LICENSE_KEY]: key }),
    signal: AbortSignal.timeout(LOADING_CONFIG.API_BOOT_TIMEOUT_MS),
  });
  const data = await response.json().catch(() => null);
  return { response, data };
};
export const LicenseProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [licenseKey, setLicenseKeyState] = useState<string | null>(resolveInitialLicenseKey);
  const [defaultKeyResolved, setDefaultKeyResolved] = useState<boolean>(() => !_.isEmpty(licenseKey));
  const [hasActivatedInSession, setHasActivatedInSession] = useState<boolean>(false);
  useEffect(() => {
    if (!licenseKey) {
      setDefaultKeyResolved(false);
      fetch(SOURCE_TEMPLATE_DEFAULT_KEY(`${API_ROUTES.LICENSE}`), { signal: AbortSignal.timeout(LOADING_CONFIG.API_BOOT_TIMEOUT_MS) })
        .then((res) => res.json())
        .then((data) => {
          const fetchedKey = _.get(data, SOURCE_TEXT_LICENSE_KEY);
          if (!_.isEmpty(fetchedKey)) {
            setLicenseKeyState(fetchedKey);
            storageUtils.set(SecurityConstants.LOCAL_STORAGE_LICENSE_KEY, fetchedKey);
          }
        })
        .catch(_.noop)
        .finally(() => setDefaultKeyResolved(true));
      return;
    }
    setDefaultKeyResolved(true);
  }, [licenseKey]);
  const clearInvalidLicenseState = useCallback(() => {
    clearBrowserLicenseSession();
    const fallbackKey = resolveInitialLicenseKey();
    if (!_.isEmpty(fallbackKey)) {
      setLicenseKeyState(fallbackKey);
      storageUtils.set(SecurityConstants.LOCAL_STORAGE_LICENSE_KEY, fallbackKey);
    } else {
      setLicenseKeyState(null);
    }
    queryClient.clear();
  }, [queryClient]);
  useEffect(() => {
    window.addEventListener(SecurityConstants.LICENSE_INVALIDATED_EVENT, clearInvalidLicenseState);
    return () => window.removeEventListener(SecurityConstants.LICENSE_INVALIDATED_EVENT, clearInvalidLicenseState);
  }, [clearInvalidLicenseState]);
  const {
    data: licenseInfo,
    isLoading: isQueryLoading,
    isError: isQueryError,
    isFetchedAfterMount,
    refetch,
  } = useQuery<LicenseInfo | null>({
    queryKey: [REFACTOR_CONSTANTS.LICENSE_QUERY_KEY, licenseKey],
    queryFn: async () => {
      if (_.isEmpty(licenseKey)) return null;
      try {
        const { response, data } = await requestLicenseValidationApi(licenseKey);
        if (!_.get(data, SecurityConstants.SUCCESS_KEY)) {
          if (isRecognizedEnvironmentKey(licenseKey)) {
            return createDefaultProLicenseInfo();
          }
          if (_.includes([SecurityConstants.HTTP_BAD_REQUEST, SecurityConstants.HTTP_UNAUTHORIZED, SecurityConstants.HTTP_FORBIDDEN], response.status)) {
            clearInvalidLicenseState();
          }
          throw new Error(_.get(data, SecurityConstants.ERROR_KEY) || REFACTOR_CONSTANTS.LICENSE_ERR_INVALID_LICENSE);
        }
        const status = _.get(data, SecurityConstants.DATA_STATUS_PATH);
        if (_.isEqual(status, LicenseStatus.ACTIVE)) {
          return _.get(data, SecurityConstants.DATA_KEY);
        }
        return createDefaultProLicenseInfo();
      } catch (err: any) {
        if (isRecognizedEnvironmentKey(licenseKey)) {
          return createDefaultProLicenseInfo();
        }
        throw err;
      }
    },
    initialData: () => {
      const cached = jsonUtils.getItem<LicenseInfo | null>(REFACTOR_CONSTANTS.LICENSE_CACHE_KEY, null);
      if (cached) return cached;
      if (!_.isEmpty(licenseKey)) return createDefaultProLicenseInfo();
      return null;
    },
    initialDataUpdatedAt: 0,
    enabled: !_.isEmpty(licenseKey),
    staleTime: REFACTOR_CONSTANTS.STALE_TIME_LICENSE_MS,
  });
  useEffect(() => {
    if (licenseInfo) jsonUtils.setItem(REFACTOR_CONSTANTS.LICENSE_CACHE_KEY, licenseInfo);
  }, [licenseInfo]);
  useEffect(() => {
    let refreshTimer: number | undefined;
    const handleUsageUpdated = () => {
      if (_.isEmpty(licenseKey)) return;
      if (_.isNumber(refreshTimer)) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void refetch();
      }, REFACTOR_CONSTANTS.USAGE_REFRESH_DEBOUNCE_MS);
    };
    window.addEventListener(SecurityConstants.USAGE_UPDATED_EVENT, handleUsageUpdated);
    return () => {
      window.removeEventListener(SecurityConstants.USAGE_UPDATED_EVENT, handleUsageUpdated);
      if (_.isNumber(refreshTimer)) window.clearTimeout(refreshTimer);
    };
  }, [licenseKey, refetch]);
  const activateLicense = useCallback(
    async (key: string): Promise<boolean | string> => {
      try {
        const { response, data } = await requestLicenseValidationApi(key);
        if (!_.get(data, SecurityConstants.SUCCESS_KEY)) {
          if (_.includes([SecurityConstants.HTTP_BAD_REQUEST, SecurityConstants.HTTP_UNAUTHORIZED, SecurityConstants.HTTP_FORBIDDEN], response.status)) {
            clearInvalidLicenseState();
          }
          return _.get(data, SecurityConstants.ERROR_KEY) || false;
        }
        const status = _.get(data, SecurityConstants.DATA_STATUS_PATH);
        if (_.isEqual(status, LicenseStatus.ACTIVE)) {
          storageUtils.set(SecurityConstants.LOCAL_STORAGE_LICENSE_KEY, key);
          setHasActivatedInSession(true);
          setLicenseKeyState(key);
          queryClient.setQueryData([REFACTOR_CONSTANTS.LICENSE_QUERY_KEY, key], _.get(data, SecurityConstants.DATA_KEY));
          return true;
        }
        clearInvalidLicenseState();
        return false;
      } catch (error: any) {
        return _.get(error, SOURCE_TEXT_MESSAGE, false);
      }
    },
    [clearInvalidLicenseState, queryClient],
  );
  const logoutLicense = useCallback(() => {
    storageUtils.remove(SecurityConstants.LOCAL_STORAGE_LICENSE_KEY);
    jsonUtils.removeItem(REFACTOR_CONSTANTS.LICENSE_CACHE_KEY);
    setLicenseKeyState(null);
    queryClient.setQueryData([REFACTOR_CONSTANTS.LICENSE_QUERY_KEY, licenseKey], null);
  }, [licenseKey, queryClient]);
  const hasImmediateLicenseSnapshot =
    Boolean(licenseInfo) &&
    (Boolean(jsonUtils.getItem<LicenseInfo | null>(REFACTOR_CONSTANTS.LICENSE_CACHE_KEY, null)) || isRecognizedEnvironmentKey(licenseKey));
  const isLoading = !defaultKeyResolved || (!_.isEmpty(licenseKey) && isQueryLoading && !licenseInfo);
  const isInitialReady =
    defaultKeyResolved &&
    (_.isEmpty(licenseKey) || hasImmediateLicenseSnapshot || isFetchedAfterMount || isQueryError || hasActivatedInSession);
  if (!isInitialReady && isInitialAppLoadingActive()) {
    holdInitialAppLoading("license-initial-sync");
  }
  useEffect(() => {
    if (!isInitialReady) {
      holdInitialAppLoading("license-initial-sync");
      return () => releaseInitialAppLoading("license-initial-sync");
    }
    releaseInitialAppLoading("license-initial-sync");
    return () => releaseInitialAppLoading("license-initial-sync");
  }, [isInitialReady]);
  return <LicenseContext.Provider value={{ licenseKey, licenseInfo: licenseInfo || null, isLoading, isInitialReady, activateLicense, logoutLicense, refetchLicense: refetch }}>{children}</LicenseContext.Provider>;
};
export const useLicense = () => {
  const context = useContext(LicenseContext);
  if (_.isNil(context)) {
    throw new Error(SecurityMessages.LICENSE_CONTEXT_ERROR);
  }
  return context;
};
