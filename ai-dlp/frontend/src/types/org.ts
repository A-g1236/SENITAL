// Organization signup response with org details
export interface OrgSignupResponse {
  org_id: string;
  org_name: string;
  admin_email: string;
  message?: string;
}

// Minimal org info for confirmation page
export interface OrgInfo {
  id: string;
  name: string;
  adminEmail: string;
}
