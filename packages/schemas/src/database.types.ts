export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      activities: {
        Row: {
          cancelled_reason: string | null;
          cover_path: string | null;
          created_at: string;
          deleted_at: string | null;
          description: string | null;
          details: NonNullable<Json>;
          ends_at: string | null;
          host_id: string;
          id: string;
          join_deadline: string | null;
          join_policy: Database["public"]["Enums"]["join_policy"];
          location: NonNullable<Json>;
          max_participants: number | null;
          min_participants: number;
          notify_office_id: string | null;
          notify_organization: boolean;
          notify_team_id: string | null;
          office_id: string | null;
          organization_id: string;
          recurrence: string | null;
          schedule_kind: Database["public"]["Enums"]["schedule_kind"];
          schema_version: number;
          starts_at: string | null;
          status: Database["public"]["Enums"]["activity_status"];
          tags: string[];
          title: string;
          tribe_id: string | null;
          type_id: string;
          updated_at: string;
          visibility: Database["public"]["Enums"]["activity_visibility"];
          waitlist_enabled: boolean;
        };
        ComputedFields: never;
        Insert: {
          cancelled_reason?: string | null;
          cover_path?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          description?: string | null;
          details?: NonNullable<Json>;
          ends_at?: string | null;
          host_id: string;
          id?: string;
          join_deadline?: string | null;
          join_policy?: Database["public"]["Enums"]["join_policy"];
          location?: NonNullable<Json>;
          max_participants?: number | null;
          min_participants?: number;
          notify_office_id?: string | null;
          notify_organization?: boolean;
          notify_team_id?: string | null;
          office_id?: string | null;
          organization_id: string;
          recurrence?: string | null;
          schedule_kind?: Database["public"]["Enums"]["schedule_kind"];
          schema_version?: number;
          starts_at?: string | null;
          status?: Database["public"]["Enums"]["activity_status"];
          tags?: string[];
          title: string;
          tribe_id?: string | null;
          type_id: string;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["activity_visibility"];
          waitlist_enabled?: boolean;
        };
        Update: {
          cancelled_reason?: string | null;
          cover_path?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          description?: string | null;
          details?: NonNullable<Json>;
          ends_at?: string | null;
          host_id?: string;
          id?: string;
          join_deadline?: string | null;
          join_policy?: Database["public"]["Enums"]["join_policy"];
          location?: NonNullable<Json>;
          max_participants?: number | null;
          min_participants?: number;
          notify_office_id?: string | null;
          notify_organization?: boolean;
          notify_team_id?: string | null;
          office_id?: string | null;
          organization_id?: string;
          recurrence?: string | null;
          schedule_kind?: Database["public"]["Enums"]["schedule_kind"];
          schema_version?: number;
          starts_at?: string | null;
          status?: Database["public"]["Enums"]["activity_status"];
          tags?: string[];
          title?: string;
          tribe_id?: string | null;
          type_id?: string;
          updated_at?: string;
          visibility?: Database["public"]["Enums"]["activity_visibility"];
          waitlist_enabled?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "activities_office_id_fkey";
            columns: ["office_id"];
            isOneToOne: false;
            referencedRelation: "offices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activities_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activities_tribe_id_fkey";
            columns: ["tribe_id"];
            isOneToOne: false;
            referencedRelation: "tribes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activities_type_id_fkey";
            columns: ["type_id"];
            isOneToOne: false;
            referencedRelation: "activity_types";
            referencedColumns: ["id"];
          },
        ];
      };
      activity_hosts: {
        Row: {
          activity_id: string;
          created_at: string;
          role: Database["public"]["Enums"]["activity_host_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          activity_id: string;
          created_at?: string;
          role?: Database["public"]["Enums"]["activity_host_role"];
          user_id: string;
        };
        Update: {
          activity_id?: string;
          created_at?: string;
          role?: Database["public"]["Enums"]["activity_host_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_hosts_activity_id_fkey";
            columns: ["activity_id"];
            isOneToOne: false;
            referencedRelation: "activities";
            referencedColumns: ["id"];
          },
        ];
      };
      activity_invites: {
        Row: {
          accepted: boolean | null;
          activity_id: string;
          created_at: string;
          invited_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          accepted?: boolean | null;
          activity_id: string;
          created_at?: string;
          invited_by?: string | null;
          user_id: string;
        };
        Update: {
          accepted?: boolean | null;
          activity_id?: string;
          created_at?: string;
          invited_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_invites_activity_id_fkey";
            columns: ["activity_id"];
            isOneToOne: false;
            referencedRelation: "activities";
            referencedColumns: ["id"];
          },
        ];
      };
      activity_orders: {
        Row: {
          activity_id: string;
          created_at: string;
          currency: string;
          id: string;
          item: string;
          note: string | null;
          price_cents: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          activity_id: string;
          created_at?: string;
          currency?: string;
          id?: string;
          item: string;
          note?: string | null;
          price_cents?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          activity_id?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          item?: string;
          note?: string | null;
          price_cents?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_orders_activity_id_fkey";
            columns: ["activity_id"];
            isOneToOne: false;
            referencedRelation: "activities";
            referencedColumns: ["id"];
          },
        ];
      };
      activity_private_details: {
        Row: {
          activity_id: string;
          details: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          activity_id: string;
          details?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          activity_id?: string;
          details?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_private_details_activity_id_fkey";
            columns: ["activity_id"];
            isOneToOne: true;
            referencedRelation: "activities";
            referencedColumns: ["id"];
          },
        ];
      };
      activity_types: {
        Row: {
          created_at: string;
          created_by: string | null;
          defaults: NonNullable<Json>;
          details_schema: NonNullable<Json>;
          icon: string;
          id: string;
          key: string;
          modules: string[];
          organization_id: string | null;
          schema_version: number;
          sort_order: number;
          status: Database["public"]["Enums"]["record_status"];
          ui_schema: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          defaults?: NonNullable<Json>;
          details_schema?: NonNullable<Json>;
          icon?: string;
          id?: string;
          key: string;
          modules?: string[];
          organization_id?: string | null;
          schema_version?: number;
          sort_order?: number;
          status?: Database["public"]["Enums"]["record_status"];
          ui_schema?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          defaults?: NonNullable<Json>;
          details_schema?: NonNullable<Json>;
          icon?: string;
          id?: string;
          key?: string;
          modules?: string[];
          organization_id?: string | null;
          schema_version?: number;
          sort_order?: number;
          status?: Database["public"]["Enums"]["record_status"];
          ui_schema?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_types_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      approvals: {
        Row: {
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          id: string;
          organization_id: string;
          reason: string | null;
          requested_by: string | null;
          status: Database["public"]["Enums"]["approval_status"];
          subject_id: string;
          subject_type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          organization_id: string;
          reason?: string | null;
          requested_by?: string | null;
          status?: Database["public"]["Enums"]["approval_status"];
          subject_id: string;
          subject_type: string;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          id?: string;
          organization_id?: string;
          reason?: string | null;
          requested_by?: string | null;
          status?: Database["public"]["Enums"]["approval_status"];
          subject_id?: string;
          subject_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "approvals_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          after: Json | null;
          before: Json | null;
          created_at: string;
          id: number;
          organization_id: string | null;
          subject_id: string | null;
          subject_type: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          after?: Json | null;
          before?: Json | null;
          created_at?: string;
          id?: never;
          organization_id?: string | null;
          subject_id?: string | null;
          subject_type: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          after?: Json | null;
          before?: Json | null;
          created_at?: string;
          id?: never;
          organization_id?: string | null;
          subject_id?: string | null;
          subject_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      building_apartments: {
        Row: {
          active: boolean;
          area_m2: number;
          id: string;
          number: number;
          opening_debt: number;
          organization_id: string;
          owner_name: string;
          parking_area_m2: number | null;
        };
        Insert: {
          active?: boolean;
          area_m2: number;
          id?: string;
          number: number;
          opening_debt?: number;
          organization_id: string;
          owner_name: string;
          parking_area_m2?: number | null;
        };
        Update: {
          active?: boolean;
          area_m2?: number;
          id?: string;
          number?: number;
          opening_debt?: number;
          organization_id?: string;
          owner_name?: string;
          parking_area_m2?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "building_apartments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "building_details";
            referencedColumns: ["organization_id"];
          },
        ];
      };
      building_bills: {
        Row: {
          apartment_id: string;
          created_at: string;
          due_on: string;
          id: string;
          invoice_number: string;
          issued_on: string;
          lines: NonNullable<Json>;
          organization_id: string;
          paid_at: string | null;
          payment_reference: string;
          period: string;
          previous_debt: number;
          recipient_address: string;
          recipient_name: string;
          subtotal: number;
          supplied_on: string;
          total: number;
        };
        Insert: {
          apartment_id: string;
          created_at?: string;
          due_on: string;
          id?: string;
          invoice_number: string;
          issued_on: string;
          lines: NonNullable<Json>;
          organization_id: string;
          paid_at?: string | null;
          payment_reference: string;
          period: string;
          previous_debt: number;
          recipient_address: string;
          recipient_name: string;
          subtotal: number;
          supplied_on: string;
          total: number;
        };
        Update: {
          apartment_id?: string;
          created_at?: string;
          due_on?: string;
          id?: string;
          invoice_number?: string;
          issued_on?: string;
          lines?: NonNullable<Json>;
          organization_id?: string;
          paid_at?: string | null;
          payment_reference?: string;
          period?: string;
          previous_debt?: number;
          recipient_address?: string;
          recipient_name?: string;
          subtotal?: number;
          supplied_on?: string;
          total?: number;
        };
        Relationships: [
          {
            foreignKeyName: "building_bills_apartment_id_fkey";
            columns: ["apartment_id"];
            isOneToOne: false;
            referencedRelation: "building_apartments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "building_bills_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "building_details";
            referencedColumns: ["organization_id"];
          },
        ];
      };
      building_details: {
        Row: {
          bank_accounts: string;
          city: string;
          electrician_phone: string;
          identification_mark: string;
          investor_phone: string;
          legal_name: string;
          maintenance_phone: string;
          manager: string;
          manager_phone: string;
          organization_id: string;
          payment_code: string;
          pib: string;
          postal_code: string;
          registration_number: string;
          plumber_phone: string;
          street: string;
        };
        Insert: {
          bank_accounts?: string;
          city?: string;
          electrician_phone?: string;
          identification_mark?: string;
          investor_phone?: string;
          legal_name?: string;
          maintenance_phone?: string;
          manager?: string;
          manager_phone?: string;
          organization_id: string;
          payment_code?: string;
          pib?: string;
          postal_code?: string;
          registration_number?: string;
          plumber_phone?: string;
          street: string;
        };
        Update: {
          bank_accounts?: string;
          city?: string;
          electrician_phone?: string;
          identification_mark?: string;
          investor_phone?: string;
          legal_name?: string;
          maintenance_phone?: string;
          manager?: string;
          manager_phone?: string;
          organization_id?: string;
          payment_code?: string;
          pib?: string;
          postal_code?: string;
          registration_number?: string;
          plumber_phone?: string;
          street?: string;
        };
        Relationships: [
          {
            foreignKeyName: "building_details_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      building_issues: {
        Row: {
          blocking_reason: string | null;
          created_at: string;
          description: string;
          id: string;
          organization_id: string;
          photo_path: string | null;
          priority: Database["public"]["Enums"]["building_issue_priority"];
          reporter_id: string | null;
          resolved_at: string | null;
          status: Database["public"]["Enums"]["building_issue_status"];
          title: string | null;
        };
        Insert: {
          blocking_reason?: string | null;
          created_at?: string;
          description: string;
          id?: string;
          organization_id: string;
          photo_path?: string | null;
          priority: Database["public"]["Enums"]["building_issue_priority"];
          reporter_id?: string | null;
          resolved_at?: string | null;
          status?: Database["public"]["Enums"]["building_issue_status"];
          title?: string | null;
        };
        Update: {
          blocking_reason?: string | null;
          created_at?: string;
          description?: string;
          id?: string;
          organization_id?: string;
          photo_path?: string | null;
          priority?: Database["public"]["Enums"]["building_issue_priority"];
          reporter_id?: string | null;
          resolved_at?: string | null;
          status?: Database["public"]["Enums"]["building_issue_status"];
          title?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "building_issues_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "building_details";
            referencedColumns: ["organization_id"];
          },
        ];
      };
      building_resident_profiles: {
        Row: {
          apartment_area_m2: number | null;
          apartment_number: string;
          electricity_meter_number: string;
          gas_meter_number: string;
          organization_id: string;
          parking_space_number: string;
          user_id: string;
          water_meter_number: string;
        };
        Insert: {
          apartment_area_m2?: number | null;
          apartment_number?: string;
          electricity_meter_number: string;
          gas_meter_number: string;
          organization_id: string;
          parking_space_number?: string;
          user_id: string;
          water_meter_number: string;
        };
        Update: {
          apartment_area_m2?: number | null;
          apartment_number?: string;
          electricity_meter_number?: string;
          gas_meter_number?: string;
          organization_id?: string;
          parking_space_number?: string;
          user_id?: string;
          water_meter_number?: string;
        };
        Relationships: [
          {
            foreignKeyName: "building_resident_profiles_organization_id_user_id_fkey";
            columns: ["organization_id", "user_id"];
            isOneToOne: true;
            referencedRelation: "organization_members";
            referencedColumns: ["organization_id", "user_id"];
          },
        ];
      };
      building_utility_rates: {
        Row: {
          electricity: number | null;
          gas: number | null;
          heating: number | null;
          organization_id: string;
          water: number | null;
        };
        Insert: {
          electricity?: number | null;
          gas?: number | null;
          heating?: number | null;
          organization_id: string;
          water?: number | null;
        };
        Update: {
          electricity?: number | null;
          gas?: number | null;
          heating?: number | null;
          organization_id?: string;
          water?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "building_utility_rates_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "building_details";
            referencedColumns: ["organization_id"];
          },
        ];
      };
      conversation_members: {
        Row: {
          conversation_id: string;
          dismissed_through: string | null;
          joined_at: string;
          last_delivered_at: string | null;
          last_read_at: string | null;
          muted_until: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          conversation_id: string;
          dismissed_through?: string | null;
          joined_at?: string;
          last_delivered_at?: string | null;
          last_read_at?: string | null;
          muted_until?: string | null;
          user_id: string;
        };
        Update: {
          conversation_id?: string;
          dismissed_through?: string | null;
          joined_at?: string;
          last_delivered_at?: string | null;
          last_read_at?: string | null;
          muted_until?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversation_members_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
        ];
      };
      conversations: {
        Row: {
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          last_message_at: string | null;
          organization_id: string | null;
          subject_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["conversation_kind"];
          last_message_at?: string | null;
          organization_id?: string | null;
          subject_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["conversation_kind"];
          last_message_at?: string | null;
          organization_id?: string | null;
          subject_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "conversations_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      invitations: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          invited_by: string | null;
          organization_id: string;
          role: Database["public"]["Enums"]["org_role"];
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          organization_id: string;
          role?: Database["public"]["Enums"]["org_role"];
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          invited_by?: string | null;
          organization_id?: string;
          role?: Database["public"]["Enums"]["org_role"];
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invitations_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      hidden_deleted_messages: {
        Row: { message_id: string; user_id: string };
        ComputedFields: never;
        Insert: { message_id: string; user_id: string };
        Update: { message_id?: string; user_id?: string };
        Relationships: [
          {
            foreignKeyName: "hidden_deleted_messages_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      message_reports: {
        Row: {
          created_at: string;
          handled_at: string | null;
          handled_by: string | null;
          id: string;
          message_id: string;
          organization_id: string | null;
          reason: string;
          reporter_id: string;
          status: Database["public"]["Enums"]["report_status"];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          message_id: string;
          organization_id?: string | null;
          reason: string;
          reporter_id: string;
          status?: Database["public"]["Enums"]["report_status"];
        };
        Update: {
          created_at?: string;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          message_id?: string;
          organization_id?: string | null;
          reason?: string;
          reporter_id?: string;
          status?: Database["public"]["Enums"]["report_status"];
        };
        Relationships: [
          {
            foreignKeyName: "message_reports_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_reports_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          attachment_name: string | null;
          attachment_type: string | null;
          link_preview: Json | null;
          author_id: string;
          body: string;
          conversation_id: string;
          created_at: string;
          deleted_at: string | null;
          deleted_by: string | null;
          edited_at: string | null;
          id: string;
          organization_id: string | null;
          reply_to_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          attachment_name?: string | null;
          attachment_type?: string | null;
          link_preview?: Json | null;
          author_id: string;
          body: string;
          conversation_id: string;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          edited_at?: string | null;
          id?: string;
          organization_id?: string | null;
          reply_to_id?: string | null;
        };
        Update: {
          attachment_name?: string | null;
          attachment_type?: string | null;
          link_preview?: Json | null;
          author_id?: string;
          body?: string;
          conversation_id?: string;
          created_at?: string;
          deleted_at?: string | null;
          deleted_by?: string | null;
          edited_at?: string | null;
          id?: string;
          organization_id?: string | null;
          reply_to_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey";
            columns: ["conversation_id"];
            isOneToOne: false;
            referencedRelation: "conversations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_reply_to_id_fkey";
            columns: ["reply_to_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          channel: string;
          enabled: boolean;
          trigger: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel: string;
          enabled?: boolean;
          trigger: string;
          user_id: string;
        };
        Update: {
          channel?: string;
          enabled?: boolean;
          trigger?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          created_at: string;
          id: string;
          organization_id: string | null;
          payload: NonNullable<Json>;
          read_at: string | null;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          organization_id?: string | null;
          payload?: NonNullable<Json>;
          read_at?: string | null;
          type: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          organization_id?: string | null;
          payload?: NonNullable<Json>;
          read_at?: string | null;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      offices: {
        Row: {
          city: string | null;
          created_at: string;
          id: string;
          name: string;
          organization_id: string;
          time_zone: string;
        };
        ComputedFields: never;
        Insert: {
          city?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          organization_id: string;
          time_zone?: string;
        };
        Update: {
          city?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          organization_id?: string;
          time_zone?: string;
        };
        Relationships: [
          {
            foreignKeyName: "offices_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_domains: {
        Row: {
          auto_join: boolean;
          created_at: string;
          domain: string;
          id: string;
          organization_id: string;
          verification_token: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          auto_join?: boolean;
          created_at?: string;
          domain: string;
          id?: string;
          organization_id: string;
          verification_token?: string;
          verified_at?: string | null;
        };
        Update: {
          auto_join?: boolean;
          created_at?: string;
          domain?: string;
          id?: string;
          organization_id?: string;
          verification_token?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "organization_domains_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          department: string | null;
          joined_at: string;
          office_id: string | null;
          organization_id: string;
          role: Database["public"]["Enums"]["org_role"];
          status: Database["public"]["Enums"]["member_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          department?: string | null;
          joined_at?: string;
          office_id?: string | null;
          organization_id: string;
          role?: Database["public"]["Enums"]["org_role"];
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          department?: string | null;
          joined_at?: string;
          office_id?: string | null;
          organization_id?: string;
          role?: Database["public"]["Enums"]["org_role"];
          status?: Database["public"]["Enums"]["member_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_office_id_fkey";
            columns: ["office_id"];
            isOneToOne: false;
            referencedRelation: "offices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_subscriptions: {
        Row: {
          created_at: string;
          current_period_end: string | null;
          organization_id: string;
          plan_key: string;
          provider: string | null;
          provider_customer_id: string | null;
          provider_subscription_id: string | null;
          seats: number | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          current_period_end?: string | null;
          organization_id: string;
          plan_key: string;
          provider?: string | null;
          provider_customer_id?: string | null;
          provider_subscription_id?: string | null;
          seats?: number | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          current_period_end?: string | null;
          organization_id?: string;
          plan_key?: string;
          provider?: string | null;
          provider_customer_id?: string | null;
          provider_subscription_id?: string | null;
          seats?: number | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_subscriptions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_subscriptions_plan_key_fkey";
            columns: ["plan_key"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["key"];
          },
        ];
      };
      organizations: {
        Row: {
          category: Database["public"]["Enums"]["organization_category"] | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          id: string;
          description: string | null;
          is_listed: boolean;
          logo_path: string | null;
          name: string;
          settings: NonNullable<Json>;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category?: Database["public"]["Enums"]["organization_category"] | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          description?: string | null;
          is_listed?: boolean;
          logo_path?: string | null;
          name: string;
          settings?: NonNullable<Json>;
          slug: string;
          updated_at?: string;
        };
        Update: {
          category?: Database["public"]["Enums"]["organization_category"] | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          id?: string;
          description?: string | null;
          is_listed?: boolean;
          logo_path?: string | null;
          name?: string;
          settings?: NonNullable<Json>;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      participations: {
        Row: {
          activity_id: string;
          created_at: string;
          decided_by: string | null;
          note: string | null;
          organization_id: string;
          position: number | null;
          status: Database["public"]["Enums"]["participation_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          activity_id: string;
          created_at?: string;
          decided_by?: string | null;
          note?: string | null;
          organization_id: string;
          position?: number | null;
          status: Database["public"]["Enums"]["participation_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          activity_id?: string;
          created_at?: string;
          decided_by?: string | null;
          note?: string | null;
          organization_id?: string;
          position?: number | null;
          status?: Database["public"]["Enums"]["participation_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "participations_activity_id_fkey";
            columns: ["activity_id"];
            isOneToOne: false;
            referencedRelation: "activities";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "participations_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          features: string[];
          is_active: boolean;
          key: string;
          limits: NonNullable<Json>;
          name_key: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          features?: string[];
          is_active?: boolean;
          key: string;
          limits?: NonNullable<Json>;
          name_key: string;
          sort_order?: number;
        };
        Update: {
          features?: string[];
          is_active?: boolean;
          key?: string;
          limits?: NonNullable<Json>;
          name_key?: string;
          sort_order?: number;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          interests: string[];
          locale: string;
          theme: Database["public"]["Enums"]["theme_preference"];
          time_zone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          id: string;
          interests?: string[];
          locale?: string;
          theme?: Database["public"]["Enums"]["theme_preference"];
          time_zone?: string;
          updated_at?: string;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          interests?: string[];
          locale?: string;
          theme?: Database["public"]["Enums"]["theme_preference"];
          time_zone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      push_tokens: {
        Row: {
          created_at: string;
          id: string;
          last_seen_at: string;
          platform: string;
          token: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          platform: string;
          token: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          platform?: string;
          token?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      reports: {
        Row: {
          created_at: string;
          handled_at: string | null;
          handled_by: string | null;
          id: string;
          organization_id: string;
          reason: string;
          reporter_id: string;
          status: Database["public"]["Enums"]["report_status"];
          subject_id: string;
          subject_type: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          organization_id: string;
          reason: string;
          reporter_id: string;
          status?: Database["public"]["Enums"]["report_status"];
          subject_id: string;
          subject_type: string;
        };
        Update: {
          created_at?: string;
          handled_at?: string | null;
          handled_by?: string | null;
          id?: string;
          organization_id?: string;
          reason?: string;
          reporter_id?: string;
          status?: Database["public"]["Enums"]["report_status"];
          subject_id?: string;
          subject_type?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reports_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      tribe_members: {
        Row: {
          decided_at: string | null;
          decided_by: string | null;
          message: string | null;
          organization_id: string | null;
          requested_at: string;
          role: Database["public"]["Enums"]["tribe_role"];
          status: Database["public"]["Enums"]["tribe_member_status"];
          tribe_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          decided_at?: string | null;
          decided_by?: string | null;
          message?: string | null;
          organization_id?: string | null;
          requested_at?: string;
          role?: Database["public"]["Enums"]["tribe_role"];
          status?: Database["public"]["Enums"]["tribe_member_status"];
          tribe_id: string;
          user_id: string;
        };
        Update: {
          decided_at?: string | null;
          decided_by?: string | null;
          message?: string | null;
          organization_id?: string | null;
          requested_at?: string;
          role?: Database["public"]["Enums"]["tribe_role"];
          status?: Database["public"]["Enums"]["tribe_member_status"];
          tribe_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tribe_members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tribe_members_tribe_id_fkey";
            columns: ["tribe_id"];
            isOneToOne: false;
            referencedRelation: "tribes";
            referencedColumns: ["id"];
          },
        ];
      };
      tribes: {
        Row: {
          cover_path: string | null;
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          is_listed: boolean;
          join_policy: Database["public"]["Enums"]["join_policy"];
          leader_id: string | null;
          name: string;
          organization_id: string | null;
          slug: string;
          status: Database["public"]["Enums"]["record_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_listed?: boolean;
          join_policy?: Database["public"]["Enums"]["join_policy"];
          leader_id?: string | null;
          name: string;
          organization_id?: string | null;
          slug: string;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
        };
        Update: {
          cover_path?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          is_listed?: boolean;
          join_policy?: Database["public"]["Enums"]["join_policy"];
          leader_id?: string | null;
          name?: string;
          organization_id?: string | null;
          slug?: string;
          status?: Database["public"]["Enums"]["record_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tribes_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      web_push_subscriptions: {
        Row: {
          auth: string;
          endpoint: string;
          p256dh: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          endpoint: string;
          p256dh: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          endpoint?: string;
          p256dh?: string;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      delete_building_bills: { Args: { p_period: string }; Returns: number };
      generate_building_bills: {
        Args: {
          p_due_on: string;
          p_issued_on: string;
          p_period: string;
          p_services: Json;
        };
        Returns: {
          apartment_id: string;
          created_at: string;
          due_on: string;
          id: string;
          invoice_number: string;
          issued_on: string;
          lines: NonNullable<Json>;
          organization_id: string;
          paid_at: string | null;
          payment_reference: string;
          period: string;
          previous_debt: number;
          recipient_address: string;
          recipient_name: string;
          subtotal: number;
          supplied_on: string;
          total: number;
        }[];
        SetofOptions: {
          from: "*";
          to: "building_bills";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      set_building_bill_paid: {
        Args: { p_bill_id: string; p_paid: boolean };
        Returns: undefined;
      };
      acknowledge_chat_delivery: { Args: { p_messages: string[] }; Returns: undefined };
      decline_organization_invitation: { Args: { p_token: string }; Returns: undefined }
      notify_existing_invitee: { Args: { p_token: string }; Returns: boolean }
      accept_invitation: { Args: { p_token: string }; Returns: string };
      account_deletion_objects: {
        Args: { p_user: string };
        Returns: { bucket_id: string; name: string }[];
      };
      add_co_host: {
        Args: { p_activity: string; p_user: string };
        Returns: undefined;
      };
      add_tribe_members: {
        Args: { p_tribe: string; p_users: string[] };
        Returns: number;
      };
      answer_studio_repeat_offer: {
        Args: { p_accept: boolean; p_org: string; p_package: string; p_record_payment?: boolean };
        Returns: boolean;
      };
      archive_tribe: {
        Args: { p_reason?: string; p_tribe: string };
        Returns: undefined;
      };
      can_invite_to_activity: { Args: { activity: string }; Returns: boolean };
      can_view_activity: { Args: { activity: string }; Returns: boolean };
      can_view_tribe: { Args: { tribe: string }; Returns: boolean };
      cancel_activity: {
        Args: { p_activity: string; p_reason?: string };
        Returns: undefined;
      };
      complete_past_activities: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      create_invitation: {
        Args: {
          p_email: string;
          p_org: string;
          p_role?: Database["public"]["Enums"]["org_role"];
        };
        Returns: string;
      };
      create_slawka: { Args: { owner_email: string }; Returns: string };
      create_tribe_with_members: {
        Args: { p_group: Json; p_members: string[] };
        Returns: string;
      };
      create_organization: {
        Args: { p_category?: Database["public"]["Enums"]["organization_category"]; p_name: string; p_slug: string };
        Returns: string;
      };
      decide_activity_type: {
        Args: { p_approve: boolean; p_type: string };
        Returns: undefined;
      };
      decide_member_approval: {
        Args: { p_approve: boolean; p_org: string; p_user: string };
        Returns: undefined;
      };
      decide_participation: {
        Args: { p_accept: boolean; p_activity: string; p_user: string };
        Returns: Database["public"]["Enums"]["participation_status"];
      };
      decide_tribe_request: {
        Args: { p_accept: boolean; p_tribe: string; p_user: string };
        Returns: undefined;
      };
      delete_message: { Args: { p_message: string }; Returns: undefined };
      delete_organization: { Args: { p_org: string }; Returns: undefined };
      delete_studio_payment: { Args: { p_org: string; p_payment: string }; Returns: undefined };
      dismiss_conversation: { Args: { p_conversation: string; p_through: string | null }; Returns: undefined };
      edit_studio_session_note: {
        Args: { p_expected_note: string; p_note: string; p_org: string; p_session: string };
        Returns: undefined;
      };
      get_building_issue_blocking_reason: { Args: { p_issue: string }; Returns: string };
      handle_message_report: {
        Args: {
          p_report: string;
          p_status: Database["public"]["Enums"]["report_status"];
        };
        Returns: undefined;
      };
      handle_report: {
        Args: {
          p_report: string;
          p_status: Database["public"]["Enums"]["report_status"];
        };
        Returns: undefined;
      };
      has_feature: { Args: { feature: string; org: string }; Returns: boolean };
      has_org_role: {
        Args: { org: string; roles: Database["public"]["Enums"]["org_role"][] };
        Returns: boolean;
      };
      has_tribe_role: {
        Args: {
          roles: Database["public"]["Enums"]["tribe_role"][];
          tribe: string;
        };
        Returns: boolean;
      };
      invite_to_activity: {
        Args: { p_activity: string; p_users: string[] };
        Returns: number;
      };
      is_active_member: { Args: { org: string }; Returns: boolean };
      is_activity_host: { Args: { activity: string }; Returns: boolean };
      is_conversation_member: {
        Args: { conversation: string };
        Returns: boolean;
      };
      is_full_member: { Args: { org: string }; Returns: boolean };
      is_org_admin: { Args: { org: string }; Returns: boolean };
      is_org_moderator: { Args: { org: string }; Returns: boolean };
      is_superowner: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_tribe_member: { Args: { tribe: string }; Returns: boolean };
      respond_to_activity_invite: {
        Args: { p_activity: string; p_accept: boolean };
        Returns: undefined;
      };
      join_activity: {
        Args: { p_activity: string; p_note?: string };
        Returns: Database["public"]["Enums"]["participation_status"];
      };
      join_tribe: {
        Args: { p_message?: string; p_tribe: string };
        Returns: Database["public"]["Enums"]["tribe_member_status"];
      };
      leave_activity: { Args: { p_activity: string }; Returns: undefined };
      leave_tribe: { Args: { p_tribe: string }; Returns: undefined };
      list_studio_repeat_offers: {
        Args: { p_org: string };
        Returns: { client_name: string; credits: number; package_id: string }[];
      };
      mark_studio_sessions_paid: {
        Args: { p_client: string; p_credits: number; p_org: string; p_sessions: string[] };
        Returns: string;
      };
      open_organization_chat: { Args: { p_org: string }; Returns: undefined };
      organization_action: {
        Args: {
          p_org: string;
          p_action: string;
          p_category?: Database["public"]["Enums"]["organization_category"];
          p_update_category?: boolean;
          p_successor?: string;
          p_name?: string;
          p_description?: string;
          p_listed?: boolean;
          p_logo_path?: string | null;
          p_reason?: string;
        };
        Returns: undefined;
      };
      organization_directory: {
        Args: { p_org?: string };
        Returns: {
          category: Database["public"]["Enums"]["organization_category"];
          created_by_me: boolean;
          id: string;
          name: string;
          description: string | null;
          logo_path: string | null;
          is_listed: boolean;
          member_count: number;
          online_count: number;
          group_count: number;
          my_role: Database["public"]["Enums"]["org_role"] | null;
          my_status: Database["public"]["Enums"]["member_status"] | null;
        }[];
      };
      save_studio_settings: { Args: { p_args: Json; p_org: string }; Returns: undefined };
      save_studio_member_and_package: { Args: { p_args: Json; p_org: string }; Returns: undefined };
      cancel_my_studio_session: { Args: { p_org: string; p_session: string }; Returns: undefined };
      studio_change: { Args: { action: string; args: Json; p_org: string }; Returns: string };
      my_studio_activity_sessions: {
        Args: never;
        Returns: {
          id: string; organization_id: string; organization_name: string;
          logo_path: string | null; starts_at: string; ends_at: string;
        }[];
      };
      studio_chat_subjects: {
        Args: { p_threads: string[] };
        Returns: { id: string; title: string; avatar_path: string | null; logo_path: string | null }[];
      };
      studio_chat_titles: {
        Args: { p_clients: string[] };
        Returns: { id: string; title: string }[];
      };
      studio_member_action: {
        Args: { p_org: string; p_client: string; p_action: string };
        Returns: string;
      };
      studio_snapshot: { Args: { p_org: string }; Returns: Json };
      touch_organization_presence: { Args: never; Returns: undefined };
      my_memberships: {
        Args: Record<PropertyKey, never>;
        Returns: {
          joined_at: string;
          name: string;
          organization_id: string;
          role: Database["public"]["Enums"]["org_role"];
          status: Database["public"]["Enums"]["member_status"];
        }[];
      };
      publish_activity_occurrences: {
        Args: {
          p_activity: Json;
          p_invitees: string[];
          p_private_details: Json;
          p_times: string[];
        };
        Returns: string;
      };
      remove_activity: {
        Args: { p_activity: string; p_reason?: string };
        Returns: undefined;
      };
      remove_co_host: {
        Args: { p_activity: string; p_user: string };
        Returns: undefined;
      };
      remove_member: {
        Args: { p_org: string; p_user: string };
        Returns: undefined;
      };
      remove_reported_message: {
        Args: { p_message: string };
        Returns: undefined;
      };
      remove_tribe_member: {
        Args: { p_ban?: boolean; p_tribe: string; p_user: string };
        Returns: undefined;
      };
      set_building_issue_status: {
        Args: {
          p_blocking_reason?: string;
          p_issue: string;
          p_status: Database["public"]["Enums"]["building_issue_status"];
        };
        Returns: undefined;
      };
      set_chat_view: {
        Args: { p_conversation: string; p_message?: string; p_view: string; p_viewing: boolean };
        Returns: undefined;
      };
      set_member_role: {
        Args: {
          p_org: string;
          p_role: Database["public"]["Enums"]["org_role"];
          p_user: string;
        };
        Returns: undefined;
      };
      set_member_status: {
        Args: {
          p_org: string;
          p_status: Database["public"]["Enums"]["member_status"];
          p_user: string;
        };
        Returns: undefined;
      };
      set_tribe_member_role: {
        Args: {
          p_role: Database["public"]["Enums"]["tribe_role"];
          p_tribe: string;
          p_user: string;
        };
        Returns: undefined;
      };
      shares_org_with: { Args: { other: string }; Returns: boolean };
      transfer_tribe_leadership: {
        Args: { p_new_leader: string; p_tribe: string };
        Returns: undefined;
      };
      update_my_building_resident_profile: {
        Args:
          | { p_apartment_number: string; p_display_name: string; p_parking_space_number: string }
          | { p_apartment_area_m2: number | null; p_apartment_number: string; p_display_name: string; p_parking_space_number: string }
          | { p_apartment_area_m2: number | null; p_apartment_number: string; p_display_name: string; p_electricity_meter_number: string; p_parking_space_number: string; p_water_meter_number: string }
          | { p_apartment_area_m2: number | null; p_apartment_number: string; p_display_name: string; p_electricity_meter_number: string; p_gas_meter_number: string; p_parking_space_number: string; p_water_meter_number: string };
        Returns: undefined;
      };
      update_my_membership: {
        Args: { p_department: string; p_office: string; p_org: string };
        Returns: undefined;
      };
      uuid_generate_v7: { Args: Record<PropertyKey, never>; Returns: string };
      within_limit: {
        Args: { current_count: number; limit_key: string; org: string };
        Returns: boolean;
      };
    };
    Enums: {
      activity_host_role: "host" | "co_host";
      activity_status:
        | "draft"
        | "published"
        | "confirmed"
        | "full"
        | "cancelled"
        | "completed";
      activity_visibility: "organization" | "tribe" | "invite";
      approval_status: "pending" | "approved" | "rejected";
      building_issue_priority: "low" | "medium" | "critical";
      building_issue_status: "todo" | "in_progress" | "resolved" | "blocked";
      conversation_kind: "tribe" | "activity" | "organization" | "studio_direct";
      join_policy: "open" | "approval" | "invite";
      member_status: "pending" | "active" | "suspended";
      organization_category:
        | "sports"
        | "food"
        | "technology"
        | "business"
        | "education"
        | "arts"
        | "games"
        | "wellness"
        | "outdoors"
        | "community"
        | "other";
      org_role: "owner" | "admin" | "moderator" | "member" | "guest";
      participation_status:
        "requested" | "going" | "waitlisted" | "declined" | "left";
      record_status: "active" | "pending" | "archived";
      report_status: "open" | "actioned" | "dismissed";
      schedule_kind: "fixed" | "flexible" | "open";
      theme_preference: "system" | "light" | "dark";
      tribe_member_status: "requested" | "active" | "declined" | "banned";
      tribe_role: "leader" | "moderator" | "member";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      activity_host_role: ["host", "co_host"],
      activity_status: [
        "draft",
        "published",
        "confirmed",
        "full",
        "cancelled",
        "completed",
      ],
      activity_visibility: ["organization", "tribe", "invite"],
      approval_status: ["pending", "approved", "rejected"],
      building_issue_priority: ["low", "medium", "critical"],
      building_issue_status: ["todo", "in_progress", "resolved", "blocked"],
      conversation_kind: ["tribe", "activity", "organization", "studio_direct"],
      join_policy: ["open", "approval", "invite"],
      member_status: ["pending", "active", "suspended"],
      organization_category: [
        "sports",
        "food",
        "technology",
        "business",
        "education",
        "arts",
        "games",
        "wellness",
        "outdoors",
        "community",
        "other",
      ],
      org_role: ["owner", "admin", "moderator", "member", "guest"],
      participation_status: [
        "requested",
        "going",
        "waitlisted",
        "declined",
        "left",
      ],
      record_status: ["active", "pending", "archived"],
      report_status: ["open", "actioned", "dismissed"],
      schedule_kind: ["fixed", "flexible", "open"],
      theme_preference: ["system", "light", "dark"],
      tribe_member_status: ["requested", "active", "declined", "banned"],
      tribe_role: ["leader", "moderator", "member"],
    },
  },
} as const;
