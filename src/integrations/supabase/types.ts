export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      agent_keys: {
        Row: {
          agent_id: string
          expires_at: string | null
          id: string
          key_hash: string
          key_prefix: string
          last_used_at: string | null
          load_test: boolean
          name: string
          org_id: string | null
          revoked_at: string | null
          rotated_at: string
          rotated_by: string | null
        }
        ComputedFields: never
        Insert: {
          agent_id: string
          expires_at?: string | null
          id?: string
          key_hash: string
          key_prefix: string
          last_used_at?: string | null
          load_test?: boolean
          name?: string
          org_id?: string | null
          revoked_at?: string | null
          rotated_at?: string
          rotated_by?: string | null
        }
        Update: {
          agent_id?: string
          expires_at?: string | null
          id?: string
          key_hash?: string
          key_prefix?: string
          last_used_at?: string | null
          load_test?: boolean
          name?: string
          org_id?: string | null
          revoked_at?: string | null
          rotated_at?: string
          rotated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agent_keys_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_scopes: {
        Row: {
          actions_blocked: boolean
          agent_id: string
          org_id: string
          scope: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actions_blocked?: boolean
          agent_id: string
          org_id: string
          scope?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          actions_blocked?: boolean
          agent_id?: string
          org_id?: string
          scope?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_scopes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_email: string | null
          actor_id: string | null
          created_at: string
          detail: string
          id: string
          org_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          detail: string
          id?: string
          org_id?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_id?: string | null
          created_at?: string
          detail?: string
          id?: string
          org_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      authenticity_checks: {
        Row: {
          artifact_kind: string
          created_at: string
          created_by: string
          facts: NonNullable<Json>
          file_name: string
          findings: NonNullable<Json>
          id: string
          org_id: string
          score: number
          verdict: string
        }
        ComputedFields: never
        Insert: {
          artifact_kind: string
          created_at?: string
          created_by: string
          facts?: NonNullable<Json>
          file_name: string
          findings?: NonNullable<Json>
          id?: string
          org_id: string
          score: number
          verdict: string
        }
        Update: {
          artifact_kind?: string
          created_at?: string
          created_by?: string
          facts?: NonNullable<Json>
          file_name?: string
          findings?: NonNullable<Json>
          id?: string
          org_id?: string
          score?: number
          verdict?: string
        }
        Relationships: [
          {
            foreignKeyName: "authenticity_checks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      demo_rate_limits: {
        Row: {
          checks: number
          ip_hash: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          checks?: number
          ip_hash: string
          window_started_at?: string
        }
        Update: {
          checks?: number
          ip_hash?: string
          window_started_at?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          action_type: string
          agent_id: string
          approval_deadline: string | null
          checks: NonNullable<Json>
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision: string
          decision_reason: string | null
          id: string
          key_id: string | null
          latency_ms: number
          org_id: string | null
          parsed: NonNullable<Json>
          reasons: NonNullable<Json>
          result: string | null
          reviewer_email: string | null
          risk: number
          risk_level: string
          simulated: boolean
          source: string
          status: string
          task: string
          user_id: string | null
          violations: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action_type: string
          agent_id: string
          approval_deadline?: string | null
          checks?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision: string
          decision_reason?: string | null
          id?: string
          key_id?: string | null
          latency_ms: number
          org_id?: string | null
          parsed: NonNullable<Json>
          reasons?: NonNullable<Json>
          result?: string | null
          reviewer_email?: string | null
          risk: number
          risk_level: string
          simulated?: boolean
          source?: string
          status: string
          task: string
          user_id?: string | null
          violations?: NonNullable<Json>
        }
        Update: {
          action_type?: string
          agent_id?: string
          approval_deadline?: string | null
          checks?: NonNullable<Json>
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision?: string
          decision_reason?: string | null
          id?: string
          key_id?: string | null
          latency_ms?: number
          org_id?: string | null
          parsed?: NonNullable<Json>
          reasons?: NonNullable<Json>
          result?: string | null
          reviewer_email?: string | null
          risk?: number
          risk_level?: string
          simulated?: boolean
          source?: string
          status?: string
          task?: string
          user_id?: string | null
          violations?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          agents: string
          company: string
          created_at: string
          email: string
          id: string
          ip_hash: string
          name: string
          use_case: string
        }
        ComputedFields: never
        Insert: {
          agents: string
          company: string
          created_at?: string
          email: string
          id?: string
          ip_hash: string
          name: string
          use_case: string
        }
        Update: {
          agents?: string
          company?: string
          created_at?: string
          email?: string
          id?: string
          ip_hash?: string
          name?: string
          use_case?: string
        }
        Relationships: []
      }
      org_memberships: {
        Row: {
          created_at: string
          id: string
          org_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          actions_blocked: boolean
          approval_timeout_seconds: number
          created_at: string
          created_by: string | null
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          actions_blocked?: boolean
          approval_timeout_seconds?: number
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
        }
        Update: {
          actions_blocked?: boolean
          approval_timeout_seconds?: number
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      policies: {
        Row: {
          created_at: string
          created_by: string | null
          enabled: boolean
          id: string
          name: string
          org_id: string | null
          rule: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          name: string
          org_id?: string | null
          rule: NonNullable<Json>
        }
        Update: {
          created_at?: string
          created_by?: string | null
          enabled?: boolean
          id?: string
          name?: string
          org_id?: string | null
          rule?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "policies_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
        }
        Relationships: []
      }
      receipts: {
        Row: {
          body: NonNullable<Json>
          created_at: string
          event_id: string | null
          hash: string
          id: string
          org_id: string | null
          prev_hash: string
          public_key: string
          signature: string
        }
        ComputedFields: never
        Insert: {
          body: NonNullable<Json>
          created_at?: string
          event_id?: string | null
          hash: string
          id?: string
          org_id?: string | null
          prev_hash: string
          public_key: string
          signature: string
        }
        Update: {
          body?: NonNullable<Json>
          created_at?: string
          event_id?: string | null
          hash?: string
          id?: string
          org_id?: string | null
          prev_hash?: string
          public_key?: string
          signature?: string
        }
        Relationships: [
          {
            foreignKeyName: "receipts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      consume_demo_check: {
        Args: { _ip_hash: string }
        Returns: {
          allowed: boolean
          remaining: number
          retry_after: number
        }[]
      }
      expire_approvals: {
        Args: { _event?: string; _org: string }
        Returns: {
          action_type: string
          agent_id: string
          approval_deadline: string | null
          checks: NonNullable<Json>
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision: string
          decision_reason: string | null
          id: string
          key_id: string | null
          latency_ms: number
          org_id: string | null
          parsed: NonNullable<Json>
          reasons: NonNullable<Json>
          result: string | null
          reviewer_email: string | null
          risk: number
          risk_level: string
          simulated: boolean
          source: string
          status: string
          task: string
          user_id: string | null
          violations: NonNullable<Json>
        }[]
        SetofOptions: {
          from: "*"
          to: "events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      has_any_role: {
        Args: {
          _roles: Database["public"]["Enums"]["app_role"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_org_role: {
        Args: {
          _org: string
          _roles: Database["public"]["Enums"]["app_role"][]
          _user: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_aal2: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_org_member: { Args: { _org: string; _user: string }; Returns: boolean }
      is_platform_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      provision_org: {
        Args: { _name: string; _owner: string }
        Returns: string
      }
      resolve_approval: {
        Args: {
          _actor: string
          _approve: boolean
          _email: string
          _event: string
          _org: string
          _reason: string
          _result: string
        }
        Returns: {
          action_type: string
          agent_id: string
          approval_deadline: string | null
          checks: NonNullable<Json>
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision: string
          decision_reason: string | null
          id: string
          key_id: string | null
          latency_ms: number
          org_id: string | null
          parsed: NonNullable<Json>
          reasons: NonNullable<Json>
          result: string | null
          reviewer_email: string | null
          risk: number
          risk_level: string
          simulated: boolean
          source: string
          status: string
          task: string
          user_id: string | null
          violations: NonNullable<Json>
        }[]
        SetofOptions: {
          from: "*"
          to: "events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      set_kill_switch: {
        Args: {
          _actor: string
          _agent: string
          _blocked: boolean
          _email: string
          _org: string
        }
        Returns: undefined
      }
      shares_org: { Args: { _a: string; _b: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "engineer" | "viewer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "engineer", "viewer"],
    },
  },
} as const
