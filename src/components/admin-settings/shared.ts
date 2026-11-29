/** 站点设置键值对 */
export interface Setting {
  key: string;
  value: string;
}

export interface Integrations {
  microsoft: {
    enabled: boolean;
    client_id: string;
    client_secret_set: boolean;
    callback_url: string;
  };
  upop: {
    enabled: boolean;
    client_id: string;
    client_secret_set: boolean;
    authorize_url: string;
    token_url: string;
    userinfo_url: string;
    scope: string;
    callback_url: string;
  };
  inu: {
    enabled: boolean;
    client_id: string;
    client_secret_set: boolean;
    redirect_uri: string;
    scopes: string;
    origin: string;
    bound_users: number;
  };
}

export interface MailConfigView {
  provider: string;
  from: string;
  resend_key_set: boolean;
  resend_key_count: number;
  smtp_host: string;
  smtp_port: number;
  smtp_user: string;
  smtp_pass_set: boolean;
  smtp_ssl: boolean;
  events?: Record<string, boolean>;
  notify_emails?: string;
}

export interface PayConfigView {
  enabled: boolean;
  api_url: string;
  pid: string;
  key_set: boolean;
  types: string[];
  sitename: string;
  configured: boolean;
  types_available: { key: string; label: string }[];
  notify_url: string;
  return_url: string;
}

export const UPOP_FIELDS: { key: string; label: string; hint?: string }[] = [
  { key: "upop_enabled", label: "启用 UPOP 绑定", hint: "true / false" },
  { key: "upop_client_id", label: "Client ID" },
  { key: "upop_client_secret", label: "Client Secret" },
  { key: "upop_authorize_url", label: "授权端点", hint: "https://.../oauth2/authorize" },
  { key: "upop_token_url", label: "令牌端点", hint: "https://.../oauth2/token" },
  { key: "upop_userinfo_url", label: "用户信息端点", hint: "https://.../oauth2/userinfo" },
  { key: "upop_scope", label: "授权 Scope", hint: "默认 openid profile" },
  { key: "upop_user_id_field", label: "用户 ID 字段", hint: "userinfo 中的唯一 ID 字段，默认 id" },
  { key: "upop_username_field", label: "用户名字段", hint: "默认 username" },
];
