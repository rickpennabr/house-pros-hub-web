/**
 * Supabase database types, generated from the live schema. Do not edit the Database type by hand:
 * run `npm run db:types` after a migration (scripts/db-types.mjs). The narrowed columns, the two
 * unions below and the short aliases at the end are kept by that script.
 */

export type BillboardSlideKind = 'image' | 'video' | 'promotion';

export type HubFeedKind =
  | 'member_joined'
  | 'pro_joined'
  | 'estimate_requested'
  | 'fix_requested'
  | 'estimate_sent'
  | 'estimate_approved'
  | 'project_scheduled'
  | 'project_photos'
  | 'feedback_left';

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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_seen: {
        Row: {
          scope: string
          seen_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          scope: string
          seen_at?: string
          user_id: string
        }
        Update: {
          scope?: string
          seen_at?: string
          user_id?: string
        }
        Relationships: []
      }
      addresses: {
        Row: {
          address_note: string | null
          address_type: 'personal' | 'business'
          apartment: string | null
          city: string | null
          created_at: string
          gate_code: string | null
          id: string
          is_active: boolean | null
          is_primary: boolean | null
          is_public: boolean | null
          is_verified: boolean | null
          label: string | null
          moved_out_date: string | null
          state: string | null
          street_address: string | null
          updated_at: string
          user_id: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address_note?: string | null
          address_type: 'personal' | 'business'
          apartment?: string | null
          city?: string | null
          created_at?: string
          gate_code?: string | null
          id?: string
          is_active?: boolean | null
          is_primary?: boolean | null
          is_public?: boolean | null
          is_verified?: boolean | null
          label?: string | null
          moved_out_date?: string | null
          state?: string | null
          street_address?: string | null
          updated_at?: string
          user_id: string
          zip_code?: string | null
        }
        Update: {
          address_note?: string | null
          address_type?: 'personal' | 'business'
          apartment?: string | null
          city?: string | null
          created_at?: string
          gate_code?: string | null
          id?: string
          is_active?: boolean | null
          is_primary?: boolean | null
          is_public?: boolean | null
          is_verified?: boolean | null
          label?: string | null
          moved_out_date?: string | null
          state?: string | null
          street_address?: string | null
          updated_at?: string
          user_id?: string
          zip_code?: string | null
        }
        Relationships: []
      }
      admin_notification_events: {
        Row: {
          created_at: string
          detail: string | null
          display_id: string
          display_name: string
          entity_id: string
          entity_type: 'customer' | 'contractor' | 'realtor' | 'installer' | 'handyman' | 'business' | 'estimate' | 'booking' | 'email'
          event_type: 'signup' | 'deletion' | 'estimate' | 'estimate_accepted' | 'booking' | 'incoming_email' | 'maintenance' | 'lead_accepted' | 'lead_declined' | 'lead_expired'
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          display_id?: string
          display_name: string
          entity_id: string
          entity_type: 'customer' | 'contractor' | 'realtor' | 'installer' | 'handyman' | 'business' | 'estimate' | 'booking' | 'email'
          event_type: 'signup' | 'deletion' | 'estimate' | 'estimate_accepted' | 'booking' | 'incoming_email' | 'maintenance' | 'lead_accepted' | 'lead_declined' | 'lead_expired'
          id?: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          display_id?: string
          display_name?: string
          entity_id?: string
          entity_type?: 'customer' | 'contractor' | 'realtor' | 'installer' | 'handyman' | 'business' | 'estimate' | 'booking' | 'email'
          event_type?: 'signup' | 'deletion' | 'estimate' | 'estimate_accepted' | 'booking' | 'incoming_email' | 'maintenance' | 'lead_accepted' | 'lead_declined' | 'lead_expired'
          id?: string
        }
        Relationships: []
      }
      admin_notification_read: {
        Row: {
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          read_at?: string
          user_id: string
        }
        Update: {
          read_at?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          user_id: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
        }
        Update: {
          user_id?: string
        }
        Relationships: []
      }
      agent_apps: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          key_prefix: string
          name: string
          revoked_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          key_prefix: string
          name: string
          revoked_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          key_prefix?: string
          name?: string
          revoked_at?: string | null
        }
        Relationships: []
      }
      ai_plant_corrections: {
        Row: {
          active: boolean
          correct_common_name: string
          correct_scientific_name: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          photo_url: string
          source_message_id: string | null
          updated_at: string
          wrong_common_name: string | null
          wrong_scientific_name: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          correct_common_name: string
          correct_scientific_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          photo_url: string
          source_message_id?: string | null
          updated_at?: string
          wrong_common_name?: string | null
          wrong_scientific_name?: string | null
        }
        Update: {
          active?: boolean
          correct_common_name?: string
          correct_scientific_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          photo_url?: string
          source_message_id?: string | null
          updated_at?: string
          wrong_common_name?: string | null
          wrong_scientific_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_plant_corrections_source_message_id_fkey"
            columns: ["source_message_id"]
            isOneToOne: false
            referencedRelation: "probot_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      api_rate_limits: {
        Row: {
          bucket_key: string
          request_count: number
          reset_at: string
        }
        ComputedFields: never
        Insert: {
          bucket_key: string
          request_count: number
          reset_at: string
        }
        Update: {
          bucket_key?: string
          request_count?: number
          reset_at?: string
        }
        Relationships: []
      }
      base_products: {
        Row: {
          base_product_id: number
          brand_id: number | null
          created_at: string
          image_url: string
          product_name: string
          product_note: string
          product_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_product_id?: number
          brand_id?: number | null
          created_at?: string
          image_url?: string
          product_name: string
          product_note?: string
          product_type?: string
          updated_at?: string
        }
        Update: {
          base_product_id?: number
          brand_id?: number | null
          created_at?: string
          image_url?: string
          product_name?: string
          product_note?: string
          product_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "base_products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["brand_id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          body: string
          category: 'hardscape' | 'landscape'
          cover_image_url: string | null
          created_at: string
          excerpt: string
          id: string
          locale: 'en' | 'es' | 'pt'
          published: boolean
          published_at: string | null
          region: string
          slug: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          category: 'hardscape' | 'landscape'
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string
          id?: string
          locale?: 'en' | 'es' | 'pt'
          published?: boolean
          published_at?: string | null
          region?: string
          slug: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          category?: 'hardscape' | 'landscape'
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string
          id?: string
          locale?: 'en' | 'es' | 'pt'
          published?: boolean
          published_at?: string | null
          region?: string
          slug?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      brands: {
        Row: {
          brand_id: number
          brand_name: string
          logo_url: string | null
        }
        ComputedFields: never
        Insert: {
          brand_id?: number
          brand_name: string
          logo_url?: string | null
        }
        Update: {
          brand_id?: number
          brand_name?: string
          logo_url?: string | null
        }
        Relationships: []
      }
      business_crew_members: {
        Row: {
          accepted_at: string | null
          business_id: string
          contact_id: string | null
          created_at: string
          display_name: string
          email: string
          id: string
          invite_token: string | null
          invited_at: string
          labor_cost_cents_per_hour: number | null
          member_role: string
          owner_id: string
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          business_id: string
          contact_id?: string | null
          created_at?: string
          display_name: string
          email: string
          id?: string
          invite_token?: string | null
          invited_at?: string
          labor_cost_cents_per_hour?: number | null
          member_role?: string
          owner_id: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          business_id?: string
          contact_id?: string | null
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          invite_token?: string | null
          invited_at?: string
          labor_cost_cents_per_hour?: number | null
          member_role?: string
          owner_id?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_crew_members_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_crew_members_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      business_feedback: {
        Row: {
          author_name: string
          author_user_id: string | null
          body: string
          business_id: string
          created_at: string
          id: string
          image_urls: string[]
          pro_responded_at: string | null
          pro_response: string | null
          pro_response_image_urls: string[]
        }
        ComputedFields: never
        Insert: {
          author_name: string
          author_user_id?: string | null
          body: string
          business_id: string
          created_at?: string
          id?: string
          image_urls?: string[]
          pro_responded_at?: string | null
          pro_response?: string | null
          pro_response_image_urls?: string[]
        }
        Update: {
          author_name?: string
          author_user_id?: string | null
          body?: string
          business_id?: string
          created_at?: string
          id?: string
          image_urls?: string[]
          pro_responded_at?: string | null
          pro_response?: string | null
          pro_response_image_urls?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "business_feedback_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      business_push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      business_services: {
        Row: {
          business_id: string
          service_name: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          service_name: string
        }
        Update: {
          business_id?: string
          service_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_services_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          appointment_buffer_minutes: number
          appointment_slot_minutes: number
          business_address_id: string | null
          business_background: string | null
          business_background_position: string | null
          business_logo: string | null
          business_name: string
          company_description: string | null
          created_at: string
          display_id: string
          display_order: number | null
          email: string | null
          id: string
          images: NonNullable<Json>
          is_active: boolean | null
          is_verified: boolean | null
          links: Json | null
          mobile_phone: string | null
          operating_hours: Json | null
          owner_bio: string | null
          owner_certifications: string | null
          owner_degrees: string | null
          owner_experience: string | null
          owner_id: string
          owner_years_experience: number | null
          phone: string | null
          primary_trade: string | null
          services: Json | null
          show_calendar_on_procard: boolean
          slug: string | null
          tab_order: NonNullable<Json>
          timezone: string | null
          trades: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          appointment_buffer_minutes?: number
          appointment_slot_minutes?: number
          business_address_id?: string | null
          business_background?: string | null
          business_background_position?: string | null
          business_logo?: string | null
          business_name: string
          company_description?: string | null
          created_at?: string
          display_id?: string
          display_order?: number | null
          email?: string | null
          id?: string
          images?: NonNullable<Json>
          is_active?: boolean | null
          is_verified?: boolean | null
          links?: Json | null
          mobile_phone?: string | null
          operating_hours?: Json | null
          owner_bio?: string | null
          owner_certifications?: string | null
          owner_degrees?: string | null
          owner_experience?: string | null
          owner_id: string
          owner_years_experience?: number | null
          phone?: string | null
          primary_trade?: string | null
          services?: Json | null
          show_calendar_on_procard?: boolean
          slug?: string | null
          tab_order?: NonNullable<Json>
          timezone?: string | null
          trades?: string[]
          updated_at?: string
        }
        Update: {
          appointment_buffer_minutes?: number
          appointment_slot_minutes?: number
          business_address_id?: string | null
          business_background?: string | null
          business_background_position?: string | null
          business_logo?: string | null
          business_name?: string
          company_description?: string | null
          created_at?: string
          display_id?: string
          display_order?: number | null
          email?: string | null
          id?: string
          images?: NonNullable<Json>
          is_active?: boolean | null
          is_verified?: boolean | null
          links?: Json | null
          mobile_phone?: string | null
          operating_hours?: Json | null
          owner_bio?: string | null
          owner_certifications?: string | null
          owner_degrees?: string | null
          owner_experience?: string | null
          owner_id?: string
          owner_years_experience?: number | null
          phone?: string | null
          primary_trade?: string | null
          services?: Json | null
          show_calendar_on_procard?: boolean
          slug?: string | null
          tab_order?: NonNullable<Json>
          timezone?: string | null
          trades?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "businesses_business_address_id_fkey"
            columns: ["business_address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_availability: {
        Row: {
          as_of: string | null
          created_at: string
          id: string
          in_stock: boolean
          item_id: string
          market: string
          price_cents: number | null
          source: string | null
          supplier_id: string | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          as_of?: string | null
          created_at?: string
          id?: string
          in_stock?: boolean
          item_id: string
          market: string
          price_cents?: number | null
          source?: string | null
          supplier_id?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          as_of?: string | null
          created_at?: string
          id?: string
          in_stock?: boolean
          item_id?: string
          market?: string
          price_cents?: number | null
          source?: string | null
          supplier_id?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "catalog_availability_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "trade_catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "catalog_availability_market_fkey"
            columns: ["market"]
            isOneToOne: false
            referencedRelation: "catalog_markets"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "catalog_availability_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "catalog_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_markets: {
        Row: {
          climate_zone: string | null
          created_at: string
          is_active: boolean
          name: string
          slug: string
          state: string
          time_zone: string
        }
        ComputedFields: never
        Insert: {
          climate_zone?: string | null
          created_at?: string
          is_active?: boolean
          name: string
          slug: string
          state: string
          time_zone?: string
        }
        Update: {
          climate_zone?: string | null
          created_at?: string
          is_active?: boolean
          name?: string
          slug?: string
          state?: string
          time_zone?: string
        }
        Relationships: []
      }
      catalog_suppliers: {
        Row: {
          address: string | null
          created_at: string
          delivery_notes: string | null
          id: string
          market: string
          name: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          delivery_notes?: string | null
          id?: string
          market: string
          name: string
          website?: string | null
        }
        Update: {
          address?: string | null
          created_at?: string
          delivery_notes?: string | null
          id?: string
          market?: string
          name?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "catalog_suppliers_market_fkey"
            columns: ["market"]
            isOneToOne: false
            referencedRelation: "catalog_markets"
            referencedColumns: ["slug"]
          },
        ]
      }
      chat_presence: {
        Row: {
          business_id: string | null
          id: string
          key: string
          last_seen_at: string
          updated_at: string
          user_id: string | null
          visitor_id: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          id?: string
          key: string
          last_seen_at?: string
          updated_at?: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Update: {
          business_id?: string | null
          id?: string
          key?: string
          last_seen_at?: string
          updated_at?: string
          user_id?: string | null
          visitor_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_presence_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      colors: {
        Row: {
          color_id: number
          color_name: string
        }
        ComputedFields: never
        Insert: {
          color_id?: number
          color_name: string
        }
        Update: {
          color_id?: number
          color_name?: string
        }
        Relationships: []
      }
      csrf_tokens: {
        Row: {
          created_at: string
          expires_at: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_place_events: {
        Row: {
          amount_cents: number | null
          booking_id: string | null
          created_at: string
          customer_id: string | null
          detail: string | null
          document_id: string | null
          estimate_id: string | null
          id: string
          invoice_id: string | null
          job_area: string | null
          kind: string
          occurred_at: string
          owner_id: string | null
          place_id: string
          pro_name: string | null
          project_id: string | null
          task_id: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number | null
          booking_id?: string | null
          created_at?: string
          customer_id?: string | null
          detail?: string | null
          document_id?: string | null
          estimate_id?: string | null
          id?: string
          invoice_id?: string | null
          job_area?: string | null
          kind: string
          occurred_at?: string
          owner_id?: string | null
          place_id: string
          pro_name?: string | null
          project_id?: string | null
          task_id?: string | null
          title: string
        }
        Update: {
          amount_cents?: number | null
          booking_id?: string | null
          created_at?: string
          customer_id?: string | null
          detail?: string | null
          document_id?: string | null
          estimate_id?: string | null
          id?: string
          invoice_id?: string | null
          job_area?: string | null
          kind?: string
          occurred_at?: string
          owner_id?: string | null
          place_id?: string
          pro_name?: string | null
          project_id?: string | null
          task_id?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_place_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "pro_estimate_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_place_events_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_place_events_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customer_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_place_events_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_place_events_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_place_events_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "customer_places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_place_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_place_events_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_places: {
        Row: {
          city: string | null
          created_at: string
          id: string
          kind: 'house' | 'business' | 'building'
          name: string
          owner_id: string | null
          photo_path: string | null
          state: string | null
          street: string | null
          updated_at: string
          user_id: string | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          id?: string
          kind?: 'house' | 'business' | 'building'
          name: string
          owner_id?: string | null
          photo_path?: string | null
          state?: string | null
          street?: string | null
          updated_at?: string
          user_id?: string | null
          zip_code?: string | null
        }
        Update: {
          city?: string | null
          created_at?: string
          id?: string
          kind?: 'house' | 'business' | 'building'
          name?: string
          owner_id?: string | null
          photo_path?: string | null
          state?: string | null
          street?: string | null
          updated_at?: string
          user_id?: string | null
          zip_code?: string | null
        }
        Relationships: []
      }
      display_id_counters: {
        Row: {
          created_at: string
          entity_code: string
          id: string
          last_value: number
          owner_scope: string
          updated_at: string
          year: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_code: string
          id?: string
          last_value?: number
          owner_scope: string
          updated_at?: string
          year: number
        }
        Update: {
          created_at?: string
          entity_code?: string
          id?: string
          last_value?: number
          owner_scope?: string
          updated_at?: string
          year?: number
        }
        Relationships: []
      }
      estimates: {
        Row: {
          additional_notes: string | null
          agent_app_id: string | null
          apartment: string | null
          budget_range: 'under_5k' | '5k_10k' | '10k_25k' | '25k_50k' | '50k_100k' | 'over_100k' | 'not_sure'
          city: string
          created_at: string
          email: string
          first_name: string
          id: string
          idempotency_key: string | null
          last_name: string
          latitude: number | null
          location_accuracy_m: number | null
          longitude: number | null
          phone: string
          preferred_contact_method: 'phone' | 'email' | 'text' | 'either'
          project_description: string
          project_drive_file_ids: string[]
          project_images: Json | null
          project_type: 'new_construction' | 'renovation' | 'repair' | 'remodel' | 'addition_extension' | 'maintenance' | 'other'
          project_type_other: string | null
          requires_hoa_approval: boolean
          source: 'web' | 'agent' | 'quick_repair'
          state: string
          street_address: string
          timeline: 'asap' | 'within_month' | '1_3_months' | '3_6_months' | '6_plus_months' | 'flexible'
          trades: NonNullable<Json>
          updated_at: string
          user_id: string | null
          wants_3d: boolean
          zip_code: string
        }
        ComputedFields: never
        Insert: {
          additional_notes?: string | null
          agent_app_id?: string | null
          apartment?: string | null
          budget_range: 'under_5k' | '5k_10k' | '10k_25k' | '25k_50k' | '50k_100k' | 'over_100k' | 'not_sure'
          city: string
          created_at?: string
          email: string
          first_name: string
          id?: string
          idempotency_key?: string | null
          last_name: string
          latitude?: number | null
          location_accuracy_m?: number | null
          longitude?: number | null
          phone: string
          preferred_contact_method: 'phone' | 'email' | 'text' | 'either'
          project_description: string
          project_drive_file_ids?: string[]
          project_images?: Json | null
          project_type: 'new_construction' | 'renovation' | 'repair' | 'remodel' | 'addition_extension' | 'maintenance' | 'other'
          project_type_other?: string | null
          requires_hoa_approval?: boolean
          source?: 'web' | 'agent' | 'quick_repair'
          state: string
          street_address: string
          timeline: 'asap' | 'within_month' | '1_3_months' | '3_6_months' | '6_plus_months' | 'flexible'
          trades: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
          wants_3d?: boolean
          zip_code: string
        }
        Update: {
          additional_notes?: string | null
          agent_app_id?: string | null
          apartment?: string | null
          budget_range?: 'under_5k' | '5k_10k' | '10k_25k' | '25k_50k' | '50k_100k' | 'over_100k' | 'not_sure'
          city?: string
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          idempotency_key?: string | null
          last_name?: string
          latitude?: number | null
          location_accuracy_m?: number | null
          longitude?: number | null
          phone?: string
          preferred_contact_method?: 'phone' | 'email' | 'text' | 'either'
          project_description?: string
          project_drive_file_ids?: string[]
          project_images?: Json | null
          project_type?: 'new_construction' | 'renovation' | 'repair' | 'remodel' | 'addition_extension' | 'maintenance' | 'other'
          project_type_other?: string | null
          requires_hoa_approval?: boolean
          source?: 'web' | 'agent' | 'quick_repair'
          state?: string
          street_address?: string
          timeline?: 'asap' | 'within_month' | '1_3_months' | '3_6_months' | '6_plus_months' | 'flexible'
          trades?: NonNullable<Json>
          updated_at?: string
          user_id?: string | null
          wants_3d?: boolean
          zip_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "estimates_agent_app_id_fkey"
            columns: ["agent_app_id"]
            isOneToOne: false
            referencedRelation: "agent_apps"
            referencedColumns: ["id"]
          },
        ]
      }
      handyman_profiles: {
        Row: {
          bio: string | null
          created_at: string
          display_name: string
          email: string | null
          id: string
          phone: string | null
          photo_url: string | null
          service_area: string | null
          slug: string
          trades: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          display_name: string
          email?: string | null
          id?: string
          phone?: string | null
          photo_url?: string | null
          service_area?: string | null
          slug: string
          trades?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          phone?: string | null
          photo_url?: string | null
          service_area?: string | null
          slug?: string
          trades?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "handyman_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_feed_events: {
        Row: {
          actor_avatar: string | null
          actor_name: string | null
          actor_user_id: string | null
          business_id: string | null
          city: string | null
          created_at: string
          event_date: string | null
          excerpt: string | null
          id: string
          kind: HubFeedKind
          occurred_at: string
          photo_day: number
          photo_day_no: number | null
          photo_drive_file_ids: string[]
          photo_single_day: boolean
          project_id: string | null
          service_label: string | null
          source_id: string
          source_table: string
          target_name: string | null
          target_user_id: string | null
          visibility: 'public' | 'pending' | 'hidden'
        }
        ComputedFields: never
        Insert: {
          actor_avatar?: string | null
          actor_name?: string | null
          actor_user_id?: string | null
          business_id?: string | null
          city?: string | null
          created_at?: string
          event_date?: string | null
          excerpt?: string | null
          id?: string
          kind: HubFeedKind
          occurred_at?: string
          photo_day?: number
          photo_day_no?: number | null
          photo_drive_file_ids?: string[]
          photo_single_day?: boolean
          project_id?: string | null
          service_label?: string | null
          source_id: string
          source_table: string
          target_name?: string | null
          target_user_id?: string | null
          visibility?: 'public' | 'pending' | 'hidden'
        }
        Update: {
          actor_avatar?: string | null
          actor_name?: string | null
          actor_user_id?: string | null
          business_id?: string | null
          city?: string | null
          created_at?: string
          event_date?: string | null
          excerpt?: string | null
          id?: string
          kind?: HubFeedKind
          occurred_at?: string
          photo_day?: number
          photo_day_no?: number | null
          photo_drive_file_ids?: string[]
          photo_single_day?: boolean
          project_id?: string | null
          service_label?: string | null
          source_id?: string
          source_table?: string
          target_name?: string | null
          target_user_id?: string | null
          visibility?: 'public' | 'pending' | 'hidden'
        }
        Relationships: [
          {
            foreignKeyName: "hub_feed_events_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hub_feed_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_plans: {
        Row: {
          created_at: string
          extra_user_price_cents: number
          features: string[]
          highlight: boolean
          included_users: number | null
          is_active: boolean
          monthly_price_cents: number
          name: string
          protrades_limit: number | null
          slug: string
          sort_order: number
          storage_gb: number
          stripe_monthly_price_id: string | null
          stripe_product_id: string | null
          stripe_yearly_price_id: string | null
          tagline: string
          trial_days: number
          updated_at: string
          yearly_price_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          extra_user_price_cents?: number
          features?: string[]
          highlight?: boolean
          included_users?: number | null
          is_active?: boolean
          monthly_price_cents?: number
          name: string
          protrades_limit?: number | null
          slug: string
          sort_order?: number
          storage_gb?: number
          stripe_monthly_price_id?: string | null
          stripe_product_id?: string | null
          stripe_yearly_price_id?: string | null
          tagline?: string
          trial_days?: number
          updated_at?: string
          yearly_price_cents?: number
        }
        Update: {
          created_at?: string
          extra_user_price_cents?: number
          features?: string[]
          highlight?: boolean
          included_users?: number | null
          is_active?: boolean
          monthly_price_cents?: number
          name?: string
          protrades_limit?: number | null
          slug?: string
          sort_order?: number
          storage_gb?: number
          stripe_monthly_price_id?: string | null
          stripe_product_id?: string | null
          stripe_yearly_price_id?: string | null
          tagline?: string
          trial_days?: number
          updated_at?: string
          yearly_price_cents?: number
        }
        Relationships: []
      }
      hub_subscriptions: {
        Row: {
          admin_note: string | null
          billing_interval: 'month' | 'year' | null
          cancel_at_period_end: boolean
          comped: boolean
          comped_until: string | null
          created_at: string
          current_period_end: string | null
          plan: string
          status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete'
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          billing_interval?: 'month' | 'year' | null
          cancel_at_period_end?: boolean
          comped?: boolean
          comped_until?: string | null
          created_at?: string
          current_period_end?: string | null
          plan?: string
          status?: 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete'
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_note?: string | null
          billing_interval?: 'month' | 'year' | null
          cancel_at_period_end?: boolean
          comped?: boolean
          comped_until?: string | null
          created_at?: string
          current_period_end?: string | null
          plan?: string
          status?: 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete'
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      incoming_emails: {
        Row: {
          attachments: Json | null
          created_at: string
          error_message: string | null
          from_email: string
          from_name: string | null
          headers: Json | null
          html_content: string | null
          id: string
          message_id: string | null
          processed_at: string | null
          received_at: string
          status: 'new' | 'processing' | 'processed' | 'failed' | 'archived'
          subject: string | null
          text_content: string | null
          to_email: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attachments?: Json | null
          created_at?: string
          error_message?: string | null
          from_email: string
          from_name?: string | null
          headers?: Json | null
          html_content?: string | null
          id?: string
          message_id?: string | null
          processed_at?: string | null
          received_at?: string
          status?: 'new' | 'processing' | 'processed' | 'failed' | 'archived'
          subject?: string | null
          text_content?: string | null
          to_email: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          attachments?: Json | null
          created_at?: string
          error_message?: string | null
          from_email?: string
          from_name?: string | null
          headers?: Json | null
          html_content?: string | null
          id?: string
          message_id?: string | null
          processed_at?: string | null
          received_at?: string
          status?: 'new' | 'processing' | 'processed' | 'failed' | 'archived'
          subject?: string | null
          text_content?: string | null
          to_email?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      installer_profiles: {
        Row: {
          bio: string | null
          created_at: string
          display_name: string
          email: string | null
          id: string
          phone: string | null
          photo_url: string | null
          service_area: string | null
          slug: string
          trades: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          display_name: string
          email?: string | null
          id?: string
          phone?: string | null
          photo_url?: string | null
          service_area?: string | null
          slug: string
          trades?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          phone?: string | null
          photo_url?: string | null
          service_area?: string | null
          slug?: string
          trades?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "installer_profiles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invitation_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          role: 'contractor' | 'realtor' | 'installer' | 'handyman'
          used_at: string | null
          used_by: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at: string
          id?: string
          role: 'contractor' | 'realtor' | 'installer' | 'handyman'
          used_at?: string | null
          used_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          role?: 'contractor' | 'realtor' | 'installer' | 'handyman'
          used_at?: string | null
          used_by?: string | null
        }
        Relationships: []
      }
      lead_referrals: {
        Row: {
          assigned_by: string | null
          business_id: string
          created_at: string
          crm_customer_id: string | null
          estimate_id: string
          expires_at: string
          id: string
          message_id: string | null
          owner_id: string
          responded_at: string | null
          status: 'offered' | 'accepted' | 'declined' | 'cancelled' | 'expired'
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          business_id: string
          created_at?: string
          crm_customer_id?: string | null
          estimate_id: string
          expires_at?: string
          id?: string
          message_id?: string | null
          owner_id: string
          responded_at?: string | null
          status?: 'offered' | 'accepted' | 'declined' | 'cancelled' | 'expired'
        }
        Update: {
          assigned_by?: string | null
          business_id?: string
          created_at?: string
          crm_customer_id?: string | null
          estimate_id?: string
          expires_at?: string
          id?: string
          message_id?: string | null
          owner_id?: string
          responded_at?: string | null
          status?: 'offered' | 'accepted' | 'declined' | 'cancelled' | 'expired'
        }
        Relationships: [
          {
            foreignKeyName: "lead_referrals_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_referrals_crm_customer_id_fkey"
            columns: ["crm_customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_referrals_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_referrals_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "probot_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      license_categories: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          name: string
          requires_contractor_license: boolean
          role: 'contractor' | 'realtor'
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          requires_contractor_license?: boolean
          role?: 'contractor' | 'realtor'
          sort_order?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          requires_contractor_license?: boolean
          role?: 'contractor' | 'realtor'
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      licenses: {
        Row: {
          business_id: string
          created_at: string
          expiry_date: string | null
          id: string
          is_active: boolean | null
          is_verified: boolean | null
          issued_date: string | null
          issuing_authority: string | null
          license_name: string | null
          license_number: string | null
          license_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          expiry_date?: string | null
          id?: string
          is_active?: boolean | null
          is_verified?: boolean | null
          issued_date?: string | null
          issuing_authority?: string | null
          license_name?: string | null
          license_number?: string | null
          license_type: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          expiry_date?: string | null
          id?: string
          is_active?: boolean | null
          is_verified?: boolean | null
          issued_date?: string | null
          issuing_authority?: string | null
          license_name?: string | null
          license_number?: string | null
          license_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "licenses_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_attempts: {
        Row: {
          attempted_at: string
          email: string
          id: string
          ip_address: string | null
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          email: string
          id?: string
          ip_address?: string | null
        }
        Update: {
          attempted_at?: string
          email?: string
          id?: string
          ip_address?: string | null
        }
        Relationships: []
      }
      pro_billboard_slides: {
        Row: {
          badge: string | null
          body: string | null
          business_id: string
          created_at: string
          cta_label: string | null
          cta_url: string | null
          duration_seconds: number
          ends_on: string | null
          extra_media_urls: string[] | null
          headline: string | null
          id: string
          is_active: boolean
          kind: BillboardSlideKind
          media_url: string | null
          price_tiers: Json | null
          sort_order: number
          starts_on: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge?: string | null
          body?: string | null
          business_id: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          duration_seconds?: number
          ends_on?: string | null
          extra_media_urls?: string[] | null
          headline?: string | null
          id?: string
          is_active?: boolean
          kind: BillboardSlideKind
          media_url?: string | null
          price_tiers?: Json | null
          sort_order?: number
          starts_on?: string | null
          updated_at?: string
        }
        Update: {
          badge?: string | null
          body?: string | null
          business_id?: string
          created_at?: string
          cta_label?: string | null
          cta_url?: string | null
          duration_seconds?: number
          ends_on?: string | null
          extra_media_urls?: string[] | null
          headline?: string | null
          id?: string
          is_active?: boolean
          kind?: BillboardSlideKind
          media_url?: string | null
          price_tiers?: Json | null
          sort_order?: number
          starts_on?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_billboard_slides_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_booking_services: {
        Row: {
          business_id: string
          category: string
          created_at: string
          description: string
          id: string
          image_url: string | null
          is_active: boolean
          name: string
          price_cents: number
          price_max_cents: number | null
          price_type: 'fixed' | 'starting_at' | 'range'
          sort_order: number
          unit: 'job' | 'hour' | 'sqft' | 'each'
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          category?: string
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          name: string
          price_cents?: number
          price_max_cents?: number | null
          price_type?: 'fixed' | 'starting_at' | 'range'
          sort_order?: number
          unit?: 'job' | 'hour' | 'sqft' | 'each'
          updated_at?: string
        }
        Update: {
          business_id?: string
          category?: string
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          name?: string
          price_cents?: number
          price_max_cents?: number | null
          price_type?: 'fixed' | 'starting_at' | 'range'
          sort_order?: number
          unit?: 'job' | 'hour' | 'sqft' | 'each'
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_booking_services_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_activity: {
        Row: {
          customer_id: string | null
          detail: string | null
          estimate_id: string | null
          id: string
          invoice_id: string | null
          kind: string
          occurred_at: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          customer_id?: string | null
          detail?: string | null
          estimate_id?: string | null
          id?: string
          invoice_id?: string | null
          kind: string
          occurred_at?: string
          owner_id: string
        }
        Update: {
          customer_id?: string | null
          detail?: string | null
          estimate_id?: string | null
          id?: string
          invoice_id?: string | null
          kind?: string
          occurred_at?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_activity_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_activity_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_activity_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_addresses: {
        Row: {
          city: string | null
          country: string | null
          created_at: string
          customer_id: string
          id: string
          is_primary: boolean
          state: string | null
          street_1: string | null
          street_2: string | null
          type: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          country?: string | null
          created_at?: string
          customer_id: string
          id?: string
          is_primary?: boolean
          state?: string | null
          street_1?: string | null
          street_2?: string | null
          type: string
          zip_code?: string | null
        }
        Update: {
          city?: string | null
          country?: string | null
          created_at?: string
          customer_id?: string
          id?: string
          is_primary?: boolean
          state?: string | null
          street_1?: string | null
          street_2?: string | null
          type?: string
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_addresses_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_availability: {
        Row: {
          created_at: string
          end_at: string
          id: string
          note: string | null
          owner_id: string
          start_at: string
          type: 'available' | 'unavailable' | 'appointment'
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_at: string
          id?: string
          note?: string | null
          owner_id: string
          start_at: string
          type: 'available' | 'unavailable' | 'appointment'
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_at?: string
          id?: string
          note?: string | null
          owner_id?: string
          start_at?: string
          type?: 'available' | 'unavailable' | 'appointment'
          updated_at?: string
        }
        Relationships: []
      }
      pro_crm_catalog_terms: {
        Row: {
          created_at: string
          id: string
          kind: 'service_category' | 'service_trade' | 'product_category' | 'unit' | 'price_type' | 'spec_name'
          label: string
          label_key: string | null
          owner_id: string
          price_mode: 'flat' | 'unit' | 'range' | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: 'service_category' | 'service_trade' | 'product_category' | 'unit' | 'price_type' | 'spec_name'
          label: string
          label_key?: never
          owner_id: string
          price_mode?: 'flat' | 'unit' | 'range' | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: 'service_category' | 'service_trade' | 'product_category' | 'unit' | 'price_type' | 'spec_name'
          label?: string
          label_key?: never
          owner_id?: string
          price_mode?: 'flat' | 'unit' | 'range' | null
        }
        Relationships: []
      }
      pro_crm_contact_methods: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          is_primary: boolean
          kind: string
          label: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          is_primary?: boolean
          kind: string
          label?: string | null
          value: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          is_primary?: boolean
          kind?: string
          label?: string | null
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_contact_methods_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_contact_roles: {
        Row: {
          contact_id: string
          created_at: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          created_at?: string
          role_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_contact_roles_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_contact_roles_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_customer_attachments: {
        Row: {
          created_at: string
          customer_id: string
          file_name: string
          file_size_bytes: number
          id: string
          owner_id: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          file_name: string
          file_size_bytes: number
          id?: string
          owner_id: string
          storage_path: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          file_name?: string
          file_size_bytes?: number
          id?: string
          owner_id?: string
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_customer_attachments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_customer_documents: {
        Row: {
          content_type: string
          created_at: string
          customer_id: string
          file_name: string
          file_path: string
          file_size_bytes: number
          id: string
          kind: 'contract' | 'project_pdf' | 'agreement' | 'other'
          maintenance_plan_id: string | null
          maintenance_visit_id: string | null
          owner_id: string
          project_id: string | null
          title: string
          visible_to_customer: boolean
        }
        ComputedFields: never
        Insert: {
          content_type: string
          created_at?: string
          customer_id: string
          file_name: string
          file_path: string
          file_size_bytes: number
          id?: string
          kind: 'contract' | 'project_pdf' | 'agreement' | 'other'
          maintenance_plan_id?: string | null
          maintenance_visit_id?: string | null
          owner_id: string
          project_id?: string | null
          title: string
          visible_to_customer?: boolean
        }
        Update: {
          content_type?: string
          created_at?: string
          customer_id?: string
          file_name?: string
          file_path?: string
          file_size_bytes?: number
          id?: string
          kind?: 'contract' | 'project_pdf' | 'agreement' | 'other'
          maintenance_plan_id?: string | null
          maintenance_visit_id?: string | null
          owner_id?: string
          project_id?: string | null
          title?: string
          visible_to_customer?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_customer_documents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_customer_documents_maintenance_plan_id_fkey"
            columns: ["maintenance_plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_customer_documents_maintenance_visit_id_fkey"
            columns: ["maintenance_visit_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_customer_documents_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_customer_places: {
        Row: {
          created_at: string
          customer_id: string
          id: string
          owner_id: string
          place_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          id?: string
          owner_id: string
          place_id: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          id?: string
          owner_id?: string
          place_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_customer_places_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_customer_places_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "customer_places"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_customers: {
        Row: {
          address_nickname: string | null
          apartment: string | null
          bcc: string | null
          billing_address_city: string | null
          billing_address_country: string | null
          billing_address_state: string | null
          billing_address_street_1: string | null
          billing_address_street_2: string | null
          billing_address_zip_code: string | null
          billing_email: string | null
          cc: string | null
          city: string | null
          company_name: string | null
          created_at: string
          custom_fields: Json | null
          display_id: string
          display_name: string | null
          email: string | null
          fax: string | null
          first_name: string
          id: string
          invoice_language: 'en' | 'es'
          labor_cost_cents_per_hour: number | null
          last_name: string
          mobile_number: string | null
          notes: string | null
          opening_balance: number | null
          other: string | null
          owner_id: string
          payment_terms: string | null
          phone: string | null
          place_id: string | null
          places_imported_at: string | null
          portal_kind: 'house' | 'business' | 'building' | null
          portal_user_id: string | null
          primary_payment_method: string | null
          review_requested_at: string | null
          shipping_address_city: string | null
          shipping_address_country: string | null
          shipping_address_state: string | null
          shipping_address_street_1: string | null
          shipping_address_street_2: string | null
          shipping_address_zip_code: string | null
          shipping_same_as_billing: boolean
          state: string | null
          street_address: string | null
          tax_id_last4: string | null
          updated_at: string
          w9_received_at: string | null
          website: string | null
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          address_nickname?: string | null
          apartment?: string | null
          bcc?: string | null
          billing_address_city?: string | null
          billing_address_country?: string | null
          billing_address_state?: string | null
          billing_address_street_1?: string | null
          billing_address_street_2?: string | null
          billing_address_zip_code?: string | null
          billing_email?: string | null
          cc?: string | null
          city?: string | null
          company_name?: string | null
          created_at?: string
          custom_fields?: Json | null
          display_id?: string
          display_name?: string | null
          email?: string | null
          fax?: string | null
          first_name: string
          id?: string
          invoice_language?: 'en' | 'es'
          labor_cost_cents_per_hour?: number | null
          last_name: string
          mobile_number?: string | null
          notes?: string | null
          opening_balance?: number | null
          other?: string | null
          owner_id: string
          payment_terms?: string | null
          phone?: string | null
          place_id?: string | null
          places_imported_at?: string | null
          portal_kind?: 'house' | 'business' | 'building' | null
          portal_user_id?: string | null
          primary_payment_method?: string | null
          review_requested_at?: string | null
          shipping_address_city?: string | null
          shipping_address_country?: string | null
          shipping_address_state?: string | null
          shipping_address_street_1?: string | null
          shipping_address_street_2?: string | null
          shipping_address_zip_code?: string | null
          shipping_same_as_billing?: boolean
          state?: string | null
          street_address?: string | null
          tax_id_last4?: string | null
          updated_at?: string
          w9_received_at?: string | null
          website?: string | null
          zip_code?: string | null
        }
        Update: {
          address_nickname?: string | null
          apartment?: string | null
          bcc?: string | null
          billing_address_city?: string | null
          billing_address_country?: string | null
          billing_address_state?: string | null
          billing_address_street_1?: string | null
          billing_address_street_2?: string | null
          billing_address_zip_code?: string | null
          billing_email?: string | null
          cc?: string | null
          city?: string | null
          company_name?: string | null
          created_at?: string
          custom_fields?: Json | null
          display_id?: string
          display_name?: string | null
          email?: string | null
          fax?: string | null
          first_name?: string
          id?: string
          invoice_language?: 'en' | 'es'
          labor_cost_cents_per_hour?: number | null
          last_name?: string
          mobile_number?: string | null
          notes?: string | null
          opening_balance?: number | null
          other?: string | null
          owner_id?: string
          payment_terms?: string | null
          phone?: string | null
          place_id?: string | null
          places_imported_at?: string | null
          portal_kind?: 'house' | 'business' | 'building' | null
          portal_user_id?: string | null
          primary_payment_method?: string | null
          review_requested_at?: string | null
          shipping_address_city?: string | null
          shipping_address_country?: string | null
          shipping_address_state?: string | null
          shipping_address_street_1?: string | null
          shipping_address_street_2?: string | null
          shipping_address_zip_code?: string | null
          shipping_same_as_billing?: boolean
          state?: string | null
          street_address?: string | null
          tax_id_last4?: string | null
          updated_at?: string
          w9_received_at?: string | null
          website?: string | null
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_customers_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "customer_places"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_document_events: {
        Row: {
          action: 'sent' | 'payment_recorded' | 'payment_voided' | 'cancelled' | 'reminded' | 'recurred'
          actor_id: string | null
          created_at: string
          id: string
          invoice_id: string
          owner_id: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          action: 'sent' | 'payment_recorded' | 'payment_voided' | 'cancelled' | 'reminded' | 'recurred'
          actor_id?: string | null
          created_at?: string
          id?: string
          invoice_id: string
          owner_id: string
          payload?: NonNullable<Json>
        }
        Update: {
          action?: 'sent' | 'payment_recorded' | 'payment_voided' | 'cancelled' | 'reminded' | 'recurred'
          actor_id?: string | null
          created_at?: string
          id?: string
          invoice_id?: string
          owner_id?: string
          payload?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_document_events_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_email_deliveries: {
        Row: {
          customer_id: string | null
          detail: string | null
          estimate_id: string | null
          id: string
          invoice_id: string | null
          kind: string
          owner_id: string
          resend_email_id: string
          sent_at: string
          status: string
          to_email: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          customer_id?: string | null
          detail?: string | null
          estimate_id?: string | null
          id?: string
          invoice_id?: string | null
          kind: string
          owner_id: string
          resend_email_id: string
          sent_at?: string
          status?: string
          to_email: string
          updated_at?: string
        }
        Update: {
          customer_id?: string | null
          detail?: string | null
          estimate_id?: string | null
          id?: string
          invoice_id?: string | null
          kind?: string
          owner_id?: string
          resend_email_id?: string
          sent_at?: string
          status?: string
          to_email?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_email_deliveries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_email_deliveries_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_email_deliveries_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_estimate_costs: {
        Row: {
          amount_cents: number
          area: string | null
          created_at: string
          detail: string | null
          estimate_id: string
          id: string
          kind: string
          name: string
          owner_id: string
          qty: number
          sort_order: number
          unit: string
          unit_cost_cents: number
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          area?: string | null
          created_at?: string
          detail?: string | null
          estimate_id: string
          id?: string
          kind?: string
          name: string
          owner_id: string
          qty?: number
          sort_order?: number
          unit?: string
          unit_cost_cents?: number
        }
        Update: {
          amount_cents?: number
          area?: string | null
          created_at?: string
          detail?: string | null
          estimate_id?: string
          id?: string
          kind?: string
          name?: string
          owner_id?: string
          qty?: number
          sort_order?: number
          unit?: string
          unit_cost_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_estimate_costs_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_estimate_materials: {
        Row: {
          area: string | null
          brand: string | null
          catalog_item_id: string | null
          created_at: string
          estimate_id: string
          id: string
          name: string
          options: string | null
          owner_id: string
          product_id: string | null
          qty: number
          sort_order: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          brand?: string | null
          catalog_item_id?: string | null
          created_at?: string
          estimate_id: string
          id?: string
          name: string
          options?: string | null
          owner_id: string
          product_id?: string | null
          qty?: number
          sort_order?: number
          unit?: string
        }
        Update: {
          area?: string | null
          brand?: string | null
          catalog_item_id?: string | null
          created_at?: string
          estimate_id?: string
          id?: string
          name?: string
          options?: string | null
          owner_id?: string
          product_id?: string | null
          qty?: number
          sort_order?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_estimate_materials_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "trade_catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_estimate_materials_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_estimate_materials_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_estimates: {
        Row: {
          agreement_kind: string
          amount_cents: number
          created_at: string
          customer_id: string
          deposit_cents: number
          discount_cents: number
          discount_kind: "percent" | "amount" | null
          discount_value: number
          display_id: string
          due_date: string | null
          id: string
          job_area: string | null
          line_items: Json | null
          maintenance_frequency: string | null
          note: string | null
          owner_id: string
          place_id: string | null
          signature_data: string | null
          signed_at: string | null
          signer_name: string | null
          source: string | null
          status: 'draft' | 'sent' | 'accepted' | 'declined'
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreement_kind?: string
          amount_cents?: number
          created_at?: string
          customer_id: string
          deposit_cents?: number
          discount_cents?: number
          discount_kind?: "percent" | "amount" | null
          discount_value?: number
          display_id?: string
          due_date?: string | null
          id?: string
          job_area?: string | null
          line_items?: Json | null
          maintenance_frequency?: string | null
          note?: string | null
          owner_id: string
          place_id?: string | null
          signature_data?: string | null
          signed_at?: string | null
          signer_name?: string | null
          source?: string | null
          status?: 'draft' | 'sent' | 'accepted' | 'declined'
          updated_at?: string
        }
        Update: {
          agreement_kind?: string
          amount_cents?: number
          created_at?: string
          customer_id?: string
          deposit_cents?: number
          discount_cents?: number
          discount_kind?: "percent" | "amount" | null
          discount_value?: number
          display_id?: string
          due_date?: string | null
          id?: string
          job_area?: string | null
          line_items?: Json | null
          maintenance_frequency?: string | null
          note?: string | null
          owner_id?: string
          place_id?: string | null
          signature_data?: string | null
          signed_at?: string | null
          signer_name?: string | null
          source?: string | null
          status?: 'draft' | 'sent' | 'accepted' | 'declined'
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_estimates_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_estimates_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "customer_places"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_expenses: {
        Row: {
          amount_cents: number
          billed_at: string | null
          billed_invoice_id: string | null
          category: string
          created_at: string
          description: string | null
          display_id: string
          expense_date: string
          id: string
          maintenance_plan_id: string | null
          note: string | null
          ordered_by: string | null
          owner_id: string
          payment_method: string | null
          po_number: string | null
          project_id: string | null
          purchase_order_id: string | null
          quantity: number | null
          receipt_url: string | null
          requested_by: string | null
          supplier_id: string | null
          tool_id: string | null
          unit: string | null
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          billed_at?: string | null
          billed_invoice_id?: string | null
          category?: string
          created_at?: string
          description?: string | null
          display_id?: string
          expense_date?: string
          id?: string
          maintenance_plan_id?: string | null
          note?: string | null
          ordered_by?: string | null
          owner_id: string
          payment_method?: string | null
          po_number?: string | null
          project_id?: string | null
          purchase_order_id?: string | null
          quantity?: number | null
          receipt_url?: string | null
          requested_by?: string | null
          supplier_id?: string | null
          tool_id?: string | null
          unit?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          amount_cents?: number
          billed_at?: string | null
          billed_invoice_id?: string | null
          category?: string
          created_at?: string
          description?: string | null
          display_id?: string
          expense_date?: string
          id?: string
          maintenance_plan_id?: string | null
          note?: string | null
          ordered_by?: string | null
          owner_id?: string
          payment_method?: string | null
          po_number?: string | null
          project_id?: string | null
          purchase_order_id?: string | null
          quantity?: number | null
          receipt_url?: string | null
          requested_by?: string | null
          supplier_id?: string | null
          tool_id?: string | null
          unit?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_expenses_billed_invoice_id_fkey"
            columns: ["billed_invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_expenses_maintenance_plan_id_fkey"
            columns: ["maintenance_plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_expenses_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_expenses_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_expenses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_expenses_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_tools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_expenses_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_hardscape_catalog: {
        Row: {
          created_at: string
          id: string
          kind: string
          name: string
          owner_id: string
          rate_cents: number
          service_group: string | null
          sort_order: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          name: string
          owner_id: string
          rate_cents?: number
          service_group?: string | null
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          name?: string
          owner_id?: string
          rate_cents?: number
          service_group?: string | null
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      pro_crm_invoice_attachments: {
        Row: {
          content_type: string
          created_at: string
          file_name: string
          file_path: string
          file_size_bytes: number
          id: string
          invoice_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          content_type: string
          created_at?: string
          file_name: string
          file_path: string
          file_size_bytes: number
          id?: string
          invoice_id: string
          owner_id: string
        }
        Update: {
          content_type?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size_bytes?: number
          id?: string
          invoice_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_invoice_attachments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_invoice_payments: {
        Row: {
          amount_cents: number
          created_at: string
          id: string
          invoice_id: string
          method: string
          note: string | null
          owner_id: string
          payment_date: string
          reference: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          id?: string
          invoice_id: string
          method?: string
          note?: string | null
          owner_id: string
          payment_date?: string
          reference?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string
          id?: string
          invoice_id?: string
          method?: string
          note?: string | null
          owner_id?: string
          payment_date?: string
          reference?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_invoice_payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_invoices: {
        Row: {
          amount_cents: number
          business_id: string | null
          company_display: Json | null
          converted_from_estimate_at: string | null
          converted_from_estimate_by: string | null
          created_at: string
          customer_id: string
          discount_cents: number
          discount_kind: "percent" | "amount" | null
          discount_value: number
          display_id: string
          due_date: string | null
          due_soon_reminded_at: string | null
          estimate_id: string | null
          id: string
          invoice_date: string
          invoice_number: string
          last_reminded_at: string | null
          last_reminder_at: string | null
          line_items: Json | null
          maintenance_plan_id: string | null
          note: string | null
          owner_id: string
          payment_applied_cents: number
          payment_terms: string | null
          place_id: string | null
          po_number: string | null
          project_id: string | null
          recurring_invoice_id: string | null
          reminder_count: number
          status: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled'
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          business_id?: string | null
          company_display?: Json | null
          converted_from_estimate_at?: string | null
          converted_from_estimate_by?: string | null
          created_at?: string
          customer_id: string
          discount_cents?: number
          discount_kind?: "percent" | "amount" | null
          discount_value?: number
          display_id?: string
          due_date?: string | null
          due_soon_reminded_at?: string | null
          estimate_id?: string | null
          id?: string
          invoice_date?: string
          invoice_number: string
          last_reminded_at?: string | null
          last_reminder_at?: string | null
          line_items?: Json | null
          maintenance_plan_id?: string | null
          note?: string | null
          owner_id: string
          payment_applied_cents?: number
          payment_terms?: string | null
          place_id?: string | null
          po_number?: string | null
          project_id?: string | null
          recurring_invoice_id?: string | null
          reminder_count?: number
          status?: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled'
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          business_id?: string | null
          company_display?: Json | null
          converted_from_estimate_at?: string | null
          converted_from_estimate_by?: string | null
          created_at?: string
          customer_id?: string
          discount_cents?: number
          discount_kind?: "percent" | "amount" | null
          discount_value?: number
          display_id?: string
          due_date?: string | null
          due_soon_reminded_at?: string | null
          estimate_id?: string | null
          id?: string
          invoice_date?: string
          invoice_number?: string
          last_reminded_at?: string | null
          last_reminder_at?: string | null
          line_items?: Json | null
          maintenance_plan_id?: string | null
          note?: string | null
          owner_id?: string
          payment_applied_cents?: number
          payment_terms?: string | null
          place_id?: string | null
          po_number?: string | null
          project_id?: string | null
          recurring_invoice_id?: string | null
          reminder_count?: number
          status?: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled'
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_invoices_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_invoices_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_invoices_maintenance_plan_id_fkey"
            columns: ["maintenance_plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_invoices_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "customer_places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_invoices_recurring_invoice_id_fkey"
            columns: ["recurring_invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_recurring_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_items: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          display_id: string
          display_order: number
          id: string
          image_url: string | null
          item_type: 'service' | 'product'
          name: string
          owner_id: string
          price_cents: number
          sku: string | null
          unit: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          display_id?: string
          display_order?: number
          id?: string
          image_url?: string | null
          item_type?: 'service' | 'product'
          name: string
          owner_id: string
          price_cents?: number
          sku?: string | null
          unit?: string | null
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          display_id?: string
          display_order?: number
          id?: string
          image_url?: string | null
          item_type?: 'service' | 'product'
          name?: string
          owner_id?: string
          price_cents?: number
          sku?: string | null
          unit?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pro_crm_line_descriptions: {
        Row: {
          created_at: string
          description: string
          description_key: string
          id: string
          item_key: string
          item_name: string
          last_used_at: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          description_key: string
          id?: string
          item_key: string
          item_name: string
          last_used_at?: string
          owner_id: string
        }
        Update: {
          created_at?: string
          description?: string
          description_key?: string
          id?: string
          item_key?: string
          item_name?: string
          last_used_at?: string
          owner_id?: string
        }
        Relationships: []
      }
      pro_crm_maintenance_day_trips: {
        Row: {
          created_at: string
          day_id: string
          duration_seconds: number | null
          ended_at: string | null
          from_customer_id: string | null
          from_visit_id: string | null
          id: string
          miles: number | null
          note: string | null
          owner_id: string
          started_at: string
          to_customer_id: string | null
          to_visit_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_id: string
          duration_seconds?: number | null
          ended_at?: string | null
          from_customer_id?: string | null
          from_visit_id?: string | null
          id?: string
          miles?: number | null
          note?: string | null
          owner_id: string
          started_at?: string
          to_customer_id?: string | null
          to_visit_id?: string | null
        }
        Update: {
          created_at?: string
          day_id?: string
          duration_seconds?: number | null
          ended_at?: string | null
          from_customer_id?: string | null
          from_visit_id?: string | null
          id?: string
          miles?: number | null
          note?: string | null
          owner_id?: string
          started_at?: string
          to_customer_id?: string | null
          to_visit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_day_trips_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_day_trips_from_customer_id_fkey"
            columns: ["from_customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_day_trips_from_visit_id_fkey"
            columns: ["from_visit_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_visits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_day_trips_to_customer_id_fkey"
            columns: ["to_customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_day_trips_to_visit_id_fkey"
            columns: ["to_visit_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_days: {
        Row: {
          business_id: string | null
          created_at: string
          ended_at: string | null
          id: string
          max_workers: number
          notes: string | null
          owner_id: string
          started_at: string
          status: string
          total_break_seconds: number
          total_labor_seconds: number
          total_trip_seconds: number
          total_visit_seconds: number
          total_work_pause_seconds: number
          trip_count: number
          updated_at: string
          visit_count: number
          work_date: string
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          max_workers?: number
          notes?: string | null
          owner_id: string
          started_at?: string
          status?: string
          total_break_seconds?: number
          total_labor_seconds?: number
          total_trip_seconds?: number
          total_visit_seconds?: number
          total_work_pause_seconds?: number
          trip_count?: number
          updated_at?: string
          visit_count?: number
          work_date: string
        }
        Update: {
          business_id?: string | null
          created_at?: string
          ended_at?: string | null
          id?: string
          max_workers?: number
          notes?: string | null
          owner_id?: string
          started_at?: string
          status?: string
          total_break_seconds?: number
          total_labor_seconds?: number
          total_trip_seconds?: number
          total_visit_seconds?: number
          total_work_pause_seconds?: number
          trip_count?: number
          updated_at?: string
          visit_count?: number
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_days_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_plans: {
        Row: {
          access_notes: string | null
          amount_cents: number | null
          created_at: string
          customer_id: string
          end_date: string | null
          frequency: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'
          id: string
          is_active: boolean
          last_visit_date: string | null
          name: string
          next_visit_date: string | null
          owner_id: string
          place_id: string | null
          scope_of_work: string | null
          source_estimate_id: string | null
          summary: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_notes?: string | null
          amount_cents?: number | null
          created_at?: string
          customer_id: string
          end_date?: string | null
          frequency: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'
          id?: string
          is_active?: boolean
          last_visit_date?: string | null
          name: string
          next_visit_date?: string | null
          owner_id: string
          place_id?: string | null
          scope_of_work?: string | null
          source_estimate_id?: string | null
          summary?: string | null
          updated_at?: string
        }
        Update: {
          access_notes?: string | null
          amount_cents?: number | null
          created_at?: string
          customer_id?: string
          end_date?: string | null
          frequency?: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'
          id?: string
          is_active?: boolean
          last_visit_date?: string | null
          name?: string
          next_visit_date?: string | null
          owner_id?: string
          place_id?: string | null
          scope_of_work?: string | null
          source_estimate_id?: string | null
          summary?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_plans_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_plans_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "customer_places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_plans_source_estimate_id_fkey"
            columns: ["source_estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_plant_images: {
        Row: {
          created_at: string
          drive_file_id: string
          id: string
          owner_id: string
          plant_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          drive_file_id: string
          id?: string
          owner_id: string
          plant_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          drive_file_id?: string
          id?: string
          owner_id?: string
          plant_id?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_plant_images_drive_file_id_fkey"
            columns: ["drive_file_id"]
            isOneToOne: false
            referencedRelation: "pro_drive_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_plant_images_plant_id_fkey"
            columns: ["plant_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plants"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_plants: {
        Row: {
          area: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          id: string
          name: string
          notes: string | null
          owner_id: string
          plan_id: string | null
          quantity: number
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          area?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          id?: string
          name: string
          notes?: string | null
          owner_id: string
          plan_id?: string | null
          quantity?: number
          sort_order?: number
          updated_at?: string
        }
        Update: {
          area?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          id?: string
          name?: string
          notes?: string | null
          owner_id?: string
          plan_id?: string | null
          quantity?: number
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_plants_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_plants_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_service_options: {
        Row: {
          created_at: string
          description_template: string
          id: string
          is_active: boolean
          is_default_seed: boolean
          name: string
          owner_id: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description_template?: string
          id?: string
          is_active?: boolean
          is_default_seed?: boolean
          name: string
          owner_id: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description_template?: string
          id?: string
          is_active?: boolean
          is_default_seed?: boolean
          name?: string
          owner_id?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      pro_crm_maintenance_visit_breaks: {
        Row: {
          created_at: string
          duration_seconds: number | null
          ended_at: string | null
          id: string
          kind: string
          reason: string | null
          started_at: string
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          kind?: string
          reason?: string | null
          started_at?: string
          visit_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          kind?: string
          reason?: string | null
          started_at?: string
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_visit_breaks_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_visit_crew: {
        Row: {
          contact_id: string | null
          created_at: string
          crew_member_id: string | null
          is_responsible: boolean
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          crew_member_id?: string | null
          is_responsible?: boolean
          visit_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          crew_member_id?: string | null
          is_responsible?: boolean
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_visit_crew_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visit_crew_crew_member_id_fkey"
            columns: ["crew_member_id"]
            isOneToOne: false
            referencedRelation: "business_crew_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visit_crew_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_visit_media: {
        Row: {
          caption: string | null
          created_at: string
          drive_file_id: string
          id: string
          kind: string
          orientation: string | null
          owner_id: string
          phase: string
          sort_order: number
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          drive_file_id: string
          id?: string
          kind: string
          orientation?: string | null
          owner_id: string
          phase: string
          sort_order?: number
          visit_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          drive_file_id?: string
          id?: string
          kind?: string
          orientation?: string | null
          owner_id?: string
          phase?: string
          sort_order?: number
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_visit_media_drive_file_id_fkey"
            columns: ["drive_file_id"]
            isOneToOne: false
            referencedRelation: "pro_drive_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visit_media_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_visit_services: {
        Row: {
          created_at: string
          description: string
          id: string
          name: string
          service_option_id: string | null
          sort_order: number
          visit_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          name: string
          service_option_id?: string | null
          sort_order?: number
          visit_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          name?: string
          service_option_id?: string | null
          sort_order?: number
          visit_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_visit_services_service_option_id_fkey"
            columns: ["service_option_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_service_options"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visit_services_visit_id_fkey"
            columns: ["visit_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_visits"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_maintenance_visits: {
        Row: {
          break_seconds: number
          business_id: string | null
          created_at: string
          created_by: string
          customer_id: string
          day_id: string | null
          duration_seconds: number | null
          ended_at: string | null
          generated_description: string | null
          id: string
          labor_seconds: number | null
          maintenance_plan_id: string | null
          notes: string | null
          owner_id: string
          pause_reason: string | null
          pause_started_at: string | null
          project_id: string | null
          responsible_contact_id: string | null
          responsible_crew_id: string | null
          started_at: string
          status: string
          updated_at: string
          work_pause_seconds: number
          worker_count: number
        }
        ComputedFields: never
        Insert: {
          break_seconds?: number
          business_id?: string | null
          created_at?: string
          created_by: string
          customer_id: string
          day_id?: string | null
          duration_seconds?: number | null
          ended_at?: string | null
          generated_description?: string | null
          id?: string
          labor_seconds?: number | null
          maintenance_plan_id?: string | null
          notes?: string | null
          owner_id: string
          pause_reason?: string | null
          pause_started_at?: string | null
          project_id?: string | null
          responsible_contact_id?: string | null
          responsible_crew_id?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          work_pause_seconds?: number
          worker_count?: number
        }
        Update: {
          break_seconds?: number
          business_id?: string | null
          created_at?: string
          created_by?: string
          customer_id?: string
          day_id?: string | null
          duration_seconds?: number | null
          ended_at?: string | null
          generated_description?: string | null
          id?: string
          labor_seconds?: number | null
          maintenance_plan_id?: string | null
          notes?: string | null
          owner_id?: string
          pause_reason?: string | null
          pause_started_at?: string | null
          project_id?: string | null
          responsible_contact_id?: string | null
          responsible_crew_id?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          work_pause_seconds?: number
          worker_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_maintenance_visits_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visits_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visits_day_id_fkey"
            columns: ["day_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_days"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visits_maintenance_plan_id_fkey"
            columns: ["maintenance_plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visits_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visits_responsible_contact_id_fkey"
            columns: ["responsible_contact_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_maintenance_visits_responsible_crew_id_fkey"
            columns: ["responsible_crew_id"]
            isOneToOne: false
            referencedRelation: "business_crew_members"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_mileage_trips: {
        Row: {
          amount_cents: number
          cost_per_mile_cents: number
          created_at: string
          created_by: string | null
          created_by_name: string | null
          customer_id: string | null
          destination_label: string | null
          end_lat: number | null
          end_lng: number | null
          ended_at: string | null
          estimate_id: string | null
          expense_id: string | null
          id: string
          maintenance_plan_id: string | null
          miles: number
          note: string | null
          origin_label: string | null
          owner_id: string
          project_id: string | null
          purpose: 'job' | 'estimate' | 'supply_run' | 'other'
          route_polyline: string | null
          start_lat: number | null
          start_lng: number | null
          started_at: string | null
          tracked: boolean
          trip_date: string
          trip_type_id: string | null
          updated_at: string
          vehicle_id: string | null
          vehicle_name: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          cost_per_mile_cents: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_id?: string | null
          destination_label?: string | null
          end_lat?: number | null
          end_lng?: number | null
          ended_at?: string | null
          estimate_id?: string | null
          expense_id?: string | null
          id?: string
          maintenance_plan_id?: string | null
          miles: number
          note?: string | null
          origin_label?: string | null
          owner_id: string
          project_id?: string | null
          purpose?: 'job' | 'estimate' | 'supply_run' | 'other'
          route_polyline?: string | null
          start_lat?: number | null
          start_lng?: number | null
          started_at?: string | null
          tracked?: boolean
          trip_date?: string
          trip_type_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
          vehicle_name: string
        }
        Update: {
          amount_cents?: number
          cost_per_mile_cents?: number
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          customer_id?: string | null
          destination_label?: string | null
          end_lat?: number | null
          end_lng?: number | null
          ended_at?: string | null
          estimate_id?: string | null
          expense_id?: string | null
          id?: string
          maintenance_plan_id?: string | null
          miles?: number
          note?: string | null
          origin_label?: string | null
          owner_id?: string
          project_id?: string | null
          purpose?: 'job' | 'estimate' | 'supply_run' | 'other'
          route_polyline?: string | null
          start_lat?: number | null
          start_lng?: number | null
          started_at?: string | null
          tracked?: boolean
          trip_date?: string
          trip_type_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
          vehicle_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_mileage_trips_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_mileage_trips_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_mileage_trips_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: true
            referencedRelation: "pro_crm_expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_mileage_trips_maintenance_plan_id_fkey"
            columns: ["maintenance_plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_mileage_trips_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_mileage_trips_trip_type_id_fkey"
            columns: ["trip_type_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_trip_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_mileage_trips_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_product_images: {
        Row: {
          created_at: string
          id: string
          image_url: string
          is_thumbnail: boolean
          owner_id: string
          product_id: string
          sort_order: number
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          is_thumbnail?: boolean
          owner_id: string
          product_id: string
          sort_order?: number
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          is_thumbnail?: boolean
          owner_id?: string
          product_id?: string
          sort_order?: number
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_product_images_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_product_specs: {
        Row: {
          id: string
          name: string
          owner_id: string
          product_id: string
          sort_order: number
          value: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          name: string
          owner_id: string
          product_id: string
          sort_order?: number
          value: string
        }
        Update: {
          id?: string
          name?: string
          owner_id?: string
          product_id?: string
          sort_order?: number
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_product_specs_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_products"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_products: {
        Row: {
          brand: string
          catalog_item_id: string | null
          category: string | null
          created_at: string
          description: string | null
          display_id: string
          display_order: number
          id: string
          name: string
          owner_id: string
          price_cents: number
          show_on_profile: boolean
          sku: string | null
          status: 'active' | 'draft'
          trade: string | null
          unit: string
          upc: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand?: string
          catalog_item_id?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          display_id?: string
          display_order?: number
          id?: string
          name: string
          owner_id: string
          price_cents?: number
          show_on_profile?: boolean
          sku?: string | null
          status?: 'active' | 'draft'
          trade?: string | null
          unit?: string
          upc?: string | null
          updated_at?: string
        }
        Update: {
          brand?: string
          catalog_item_id?: string | null
          category?: string | null
          created_at?: string
          description?: string | null
          display_id?: string
          display_order?: number
          id?: string
          name?: string
          owner_id?: string
          price_cents?: number
          show_on_profile?: boolean
          sku?: string | null
          status?: 'active' | 'draft'
          trade?: string | null
          unit?: string
          upc?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_products_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "trade_catalog_items"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_project_material_deliveries: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string | null
          delivered_on: string
          id: string
          material_id: string
          note: string | null
          owner_id: string
          project_id: string
          quantity: number
          source: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delivered_on?: string
          id?: string
          material_id: string
          note?: string | null
          owner_id: string
          project_id: string
          quantity: number
          source?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delivered_on?: string
          id?: string
          material_id?: string
          note?: string | null
          owner_id?: string
          project_id?: string
          quantity?: number
          source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_project_material_deliveries_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_project_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_project_material_deliveries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_project_materials: {
        Row: {
          catalog_item_id: string | null
          created_at: string
          created_by: string | null
          estimate_material_id: string | null
          estimated_qty: number | null
          id: string
          name: string
          note: string | null
          owner_id: string
          planned_qty: number
          product_id: string | null
          project_id: string
          sort_order: number
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          catalog_item_id?: string | null
          created_at?: string
          created_by?: string | null
          estimate_material_id?: string | null
          estimated_qty?: number | null
          id?: string
          name: string
          note?: string | null
          owner_id: string
          planned_qty?: number
          product_id?: string | null
          project_id: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Update: {
          catalog_item_id?: string | null
          created_at?: string
          created_by?: string | null
          estimate_material_id?: string | null
          estimated_qty?: number | null
          id?: string
          name?: string
          note?: string | null
          owner_id?: string
          planned_qty?: number
          product_id?: string | null
          project_id?: string
          sort_order?: number
          unit?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_project_materials_catalog_item_id_fkey"
            columns: ["catalog_item_id"]
            isOneToOne: false
            referencedRelation: "trade_catalog_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_project_materials_estimate_material_id_fkey"
            columns: ["estimate_material_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimate_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_project_materials_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_project_materials_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_project_members: {
        Row: {
          contact_id: string
          created_at: string
          project_id: string
          role_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          created_at?: string
          project_id: string
          role_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          project_id?: string
          role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_project_members_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_project_members_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_project_members_role_id_fkey"
            columns: ["role_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_project_phases: {
        Row: {
          created_at: string
          customer_note: string | null
          end_date: string | null
          id: string
          name: string
          owner_id: string
          project_id: string
          sort_order: number
          start_date: string | null
          status: 'planned' | 'in_progress' | 'done'
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_note?: string | null
          end_date?: string | null
          id?: string
          name: string
          owner_id: string
          project_id: string
          sort_order?: number
          start_date?: string | null
          status?: 'planned' | 'in_progress' | 'done'
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_note?: string | null
          end_date?: string | null
          id?: string
          name?: string
          owner_id?: string
          project_id?: string
          sort_order?: number
          start_date?: string | null
          status?: 'planned' | 'in_progress' | 'done'
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_project_phases_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_projects: {
        Row: {
          created_at: string
          customer_id: string
          display_id: string
          end_date: string | null
          estimate_id: string | null
          id: string
          name: string
          note: string | null
          owner_id: string
          place_id: string | null
          shared: boolean
          start_date: string | null
          start_notice_sent_at: string | null
          status: 'planned' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled'
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_id: string
          display_id?: string
          end_date?: string | null
          estimate_id?: string | null
          id?: string
          name: string
          note?: string | null
          owner_id: string
          place_id?: string | null
          shared?: boolean
          start_date?: string | null
          start_notice_sent_at?: string | null
          status?: 'planned' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled'
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_id?: string
          display_id?: string
          end_date?: string | null
          estimate_id?: string | null
          id?: string
          name?: string
          note?: string | null
          owner_id?: string
          place_id?: string | null
          shared?: boolean
          start_date?: string | null
          start_notice_sent_at?: string | null
          status?: 'planned' | 'in_progress' | 'on_hold' | 'completed' | 'cancelled'
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_projects_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_projects_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_projects_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "customer_places"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_purchase_order_lines: {
        Row: {
          created_at: string
          description: string
          id: string
          material_id: string | null
          owner_id: string
          purchase_order_id: string
          quantity: number
          received_qty: number
          sort_order: number
          unit: string
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          material_id?: string | null
          owner_id: string
          purchase_order_id: string
          quantity: number
          received_qty?: number
          sort_order?: number
          unit?: string
          unit_price_cents?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          material_id?: string | null
          owner_id?: string
          purchase_order_id?: string
          quantity?: number
          received_qty?: number
          sort_order?: number
          unit?: string
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_purchase_order_lines_material_id_fkey"
            columns: ["material_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_project_materials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_purchase_order_lines_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_purchase_orders: {
        Row: {
          confirmed_at: string | null
          created_at: string
          delivery_address: string | null
          id: string
          needed_by: string | null
          notes: string | null
          order_date: string
          owner_id: string
          po_number: string
          project_id: string | null
          sent_at: string | null
          share_token: string | null
          shipping_cents: number
          status: string
          subtotal_cents: number
          supplier_id: string | null
          tax_cents: number
          total_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          delivery_address?: string | null
          id?: string
          needed_by?: string | null
          notes?: string | null
          order_date?: string
          owner_id: string
          po_number: string
          project_id?: string | null
          sent_at?: string | null
          share_token?: string | null
          shipping_cents?: number
          status?: string
          subtotal_cents?: number
          supplier_id?: string | null
          tax_cents?: number
          total_cents?: number
          updated_at?: string
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          delivery_address?: string | null
          id?: string
          needed_by?: string | null
          notes?: string | null
          order_date?: string
          owner_id?: string
          po_number?: string
          project_id?: string | null
          sent_at?: string | null
          share_token?: string | null
          shipping_cents?: number
          status?: string
          subtotal_cents?: number
          supplier_id?: string | null
          tax_cents?: number
          total_cents?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_purchase_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_recurring_invoices: {
        Row: {
          amount_cents: number
          business_id: string | null
          created_at: string
          customer_id: string
          end_date: string | null
          frequency: 'weekly' | 'biweekly' | 'monthly' | 'yearly'
          id: string
          is_active: boolean
          line_items: Json | null
          next_run_date: string
          note: string | null
          owner_id: string
          payment_terms: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          business_id?: string | null
          created_at?: string
          customer_id: string
          end_date?: string | null
          frequency?: 'weekly' | 'biweekly' | 'monthly' | 'yearly'
          id?: string
          is_active?: boolean
          line_items?: Json | null
          next_run_date: string
          note?: string | null
          owner_id: string
          payment_terms?: string | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          business_id?: string | null
          created_at?: string
          customer_id?: string
          end_date?: string | null
          frequency?: 'weekly' | 'biweekly' | 'monthly' | 'yearly'
          id?: string
          is_active?: boolean
          line_items?: Json | null
          next_run_date?: string
          note?: string | null
          owner_id?: string
          payment_terms?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_recurring_invoices_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_recurring_invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_roles: {
        Row: {
          can_invoice: boolean
          created_at: string
          id: string
          is_system: boolean
          name: string
          owner_id: string | null
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          can_invoice?: boolean
          created_at?: string
          id?: string
          is_system?: boolean
          name: string
          owner_id?: string | null
          slug: string
          sort_order?: number
        }
        Update: {
          can_invoice?: boolean
          created_at?: string
          id?: string
          is_system?: boolean
          name?: string
          owner_id?: string | null
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      pro_crm_service_images: {
        Row: {
          created_at: string
          id: string
          image_url: string
          is_thumbnail: boolean
          owner_id: string
          service_id: string
          sort_order: number
          storage_path: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          is_thumbnail?: boolean
          owner_id: string
          service_id: string
          sort_order?: number
          storage_path?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          is_thumbnail?: boolean
          owner_id?: string
          service_id?: string
          sort_order?: number
          storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_service_images_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_services"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_services: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          display_id: string
          display_order: number
          id: string
          name: string
          owner_id: string
          price_cents: number
          price_max_cents: number | null
          price_min_cents: number | null
          price_mode: 'flat' | 'unit' | 'range'
          price_type: string
          show_on_profile: boolean
          trade: string | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          display_id?: string
          display_order?: number
          id?: string
          name: string
          owner_id: string
          price_cents?: number
          price_max_cents?: number | null
          price_min_cents?: number | null
          price_mode?: 'flat' | 'unit' | 'range'
          price_type?: string
          show_on_profile?: boolean
          trade?: string | null
          unit?: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          display_id?: string
          display_order?: number
          id?: string
          name?: string
          owner_id?: string
          price_cents?: number
          price_max_cents?: number | null
          price_min_cents?: number | null
          price_mode?: 'flat' | 'unit' | 'range'
          price_type?: string
          show_on_profile?: boolean
          trade?: string | null
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      pro_crm_tasks: {
        Row: {
          created_at: string
          created_by: string | null
          customer_id: string | null
          display_id: string
          end_at: string
          id: string
          meeting_with: string | null
          note: string | null
          other_label: string | null
          owner_id: string
          start_at: string
          task_type: 'estimate_appointment' | 'business_meeting' | 'follow_up' | 'other'
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          display_id?: string
          end_at: string
          id?: string
          meeting_with?: string | null
          note?: string | null
          other_label?: string | null
          owner_id: string
          start_at: string
          task_type: 'estimate_appointment' | 'business_meeting' | 'follow_up' | 'other'
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          display_id?: string
          end_at?: string
          id?: string
          meeting_with?: string | null
          note?: string | null
          other_label?: string | null
          owner_id?: string
          start_at?: string
          task_type?: 'estimate_appointment' | 'business_meeting' | 'follow_up' | 'other'
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_tasks_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_time_entries: {
        Row: {
          contact_id: string | null
          created_at: string
          crew_member_id: string | null
          hours: number
          id: string
          maintenance_plan_id: string | null
          note: string | null
          owner_id: string
          person_name: string | null
          project_id: string | null
          rate_cents_per_hour: number
          updated_at: string
          work_date: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          crew_member_id?: string | null
          hours: number
          id?: string
          maintenance_plan_id?: string | null
          note?: string | null
          owner_id: string
          person_name?: string | null
          project_id?: string | null
          rate_cents_per_hour?: number
          updated_at?: string
          work_date?: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          crew_member_id?: string | null
          hours?: number
          id?: string
          maintenance_plan_id?: string | null
          note?: string | null
          owner_id?: string
          person_name?: string | null
          project_id?: string | null
          rate_cents_per_hour?: number
          updated_at?: string
          work_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_time_entries_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_time_entries_crew_member_id_fkey"
            columns: ["crew_member_id"]
            isOneToOne: false
            referencedRelation: "business_crew_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_time_entries_maintenance_plan_id_fkey"
            columns: ["maintenance_plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_time_entries_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_tool_events: {
        Row: {
          actor_id: string | null
          assigned_crew_id: string | null
          created_at: string
          id: string
          maintenance_plan_id: string | null
          note: string | null
          owner_id: string
          project_id: string | null
          status: string | null
          tool_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          assigned_crew_id?: string | null
          created_at?: string
          id?: string
          maintenance_plan_id?: string | null
          note?: string | null
          owner_id: string
          project_id?: string | null
          status?: string | null
          tool_id: string
        }
        Update: {
          actor_id?: string | null
          assigned_crew_id?: string | null
          created_at?: string
          id?: string
          maintenance_plan_id?: string | null
          note?: string | null
          owner_id?: string
          project_id?: string | null
          status?: string | null
          tool_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_tool_events_assigned_crew_id_fkey"
            columns: ["assigned_crew_id"]
            isOneToOne: false
            referencedRelation: "business_crew_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_tool_events_maintenance_plan_id_fkey"
            columns: ["maintenance_plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_tool_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_tool_events_tool_id_fkey"
            columns: ["tool_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_tools"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_tools: {
        Row: {
          assigned_crew_id: string | null
          brand: string | null
          category: string | null
          created_at: string
          daily_rate_cents: number | null
          id: string
          kind: string
          location: string | null
          maintenance_plan_id: string | null
          model: string | null
          name: string
          next_service_date: string | null
          note: string | null
          owner_id: string
          photo_drive_file_id: string | null
          project_id: string | null
          purchase_cents: number
          purchase_date: string | null
          quantity: number
          retired_at: string | null
          salvage_cents: number
          serial_number: string | null
          status: string
          updated_at: string
          useful_life_years: number
        }
        ComputedFields: never
        Insert: {
          assigned_crew_id?: string | null
          brand?: string | null
          category?: string | null
          created_at?: string
          daily_rate_cents?: number | null
          id?: string
          kind?: string
          location?: string | null
          maintenance_plan_id?: string | null
          model?: string | null
          name: string
          next_service_date?: string | null
          note?: string | null
          owner_id: string
          photo_drive_file_id?: string | null
          project_id?: string | null
          purchase_cents?: number
          purchase_date?: string | null
          quantity?: number
          retired_at?: string | null
          salvage_cents?: number
          serial_number?: string | null
          status?: string
          updated_at?: string
          useful_life_years?: number
        }
        Update: {
          assigned_crew_id?: string | null
          brand?: string | null
          category?: string | null
          created_at?: string
          daily_rate_cents?: number | null
          id?: string
          kind?: string
          location?: string | null
          maintenance_plan_id?: string | null
          model?: string | null
          name?: string
          next_service_date?: string | null
          note?: string | null
          owner_id?: string
          photo_drive_file_id?: string | null
          project_id?: string | null
          purchase_cents?: number
          purchase_date?: string | null
          quantity?: number
          retired_at?: string | null
          salvage_cents?: number
          serial_number?: string | null
          status?: string
          updated_at?: string
          useful_life_years?: number
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_tools_assigned_crew_id_fkey"
            columns: ["assigned_crew_id"]
            isOneToOne: false
            referencedRelation: "business_crew_members"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_tools_maintenance_plan_id_fkey"
            columns: ["maintenance_plan_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_maintenance_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_tools_photo_drive_file_id_fkey"
            columns: ["photo_drive_file_id"]
            isOneToOne: false
            referencedRelation: "pro_drive_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_tools_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_trip_live: {
        Row: {
          customer_id: string | null
          owner_id: string
          points: NonNullable<Json>
          started_at: string
          trip_type_id: string | null
          updated_at: string
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          customer_id?: string | null
          owner_id: string
          points?: NonNullable<Json>
          started_at?: string
          trip_type_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          customer_id?: string | null
          owner_id?: string
          points?: NonNullable<Json>
          started_at?: string
          trip_type_id?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_crm_trip_live_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_trip_live_trip_type_id_fkey"
            columns: ["trip_type_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_trip_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_crm_trip_live_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_crm_trip_types: {
        Row: {
          created_at: string
          id: string
          label: string
          owner_id: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          owner_id: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          owner_id?: string
          sort_order?: number
        }
        Relationships: []
      }
      pro_crm_vehicles: {
        Row: {
          annual_miles: number | null
          average_trip_miles: number | null
          created_at: string
          depreciation_cents: number
          fuel_price_cents: number | null
          id: string
          insurance_cents: number
          maintenance_cents: number
          mpg: number | null
          name: string
          note: string | null
          other_cents: number
          owner_id: string
          registration_cents: number
          tires_cents: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annual_miles?: number | null
          average_trip_miles?: number | null
          created_at?: string
          depreciation_cents?: number
          fuel_price_cents?: number | null
          id?: string
          insurance_cents?: number
          maintenance_cents?: number
          mpg?: number | null
          name: string
          note?: string | null
          other_cents?: number
          owner_id: string
          registration_cents?: number
          tires_cents?: number
          updated_at?: string
        }
        Update: {
          annual_miles?: number | null
          average_trip_miles?: number | null
          created_at?: string
          depreciation_cents?: number
          fuel_price_cents?: number | null
          id?: string
          insurance_cents?: number
          maintenance_cents?: number
          mpg?: number | null
          name?: string
          note?: string | null
          other_cents?: number
          owner_id?: string
          registration_cents?: number
          tires_cents?: number
          updated_at?: string
        }
        Relationships: []
      }
      pro_drive_billing: {
        Row: {
          created_at: string
          last_usage_reported_at: string | null
          last_usage_reported_gb: number
          overage_enabled: boolean
          overage_stripe_item_id: string | null
          overage_stripe_subscription_id: string | null
          updated_at: string
          user_id: string
          warned_at_100: string | null
          warned_at_80: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          last_usage_reported_at?: string | null
          last_usage_reported_gb?: number
          overage_enabled?: boolean
          overage_stripe_item_id?: string | null
          overage_stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
          warned_at_100?: string | null
          warned_at_80?: string | null
        }
        Update: {
          created_at?: string
          last_usage_reported_at?: string | null
          last_usage_reported_gb?: number
          overage_enabled?: boolean
          overage_stripe_item_id?: string | null
          overage_stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
          warned_at_100?: string | null
          warned_at_80?: string | null
        }
        Relationships: []
      }
      pro_drive_files: {
        Row: {
          created_at: string
          created_by: string
          folder_id: string | null
          id: string
          mime_type: string
          name: string
          owner_id: string
          owner_type: 'user' | 'business'
          size_bytes: number
          storage_path: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          folder_id?: string | null
          id?: string
          mime_type: string
          name: string
          owner_id: string
          owner_type: 'user' | 'business'
          size_bytes: number
          storage_path: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          folder_id?: string | null
          id?: string
          mime_type?: string
          name?: string
          owner_id?: string
          owner_type?: 'user' | 'business'
          size_bytes?: number
          storage_path?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_drive_files_folder_id_fkey"
            columns: ["folder_id"]
            isOneToOne: false
            referencedRelation: "pro_drive_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_drive_folders: {
        Row: {
          created_at: string
          created_by: string
          id: string
          name: string
          owner_id: string
          owner_type: 'user' | 'business'
          parent_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          name: string
          owner_id: string
          owner_type: 'user' | 'business'
          parent_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          name?: string
          owner_id?: string
          owner_type?: 'user' | 'business'
          parent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_drive_folders_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "pro_drive_folders"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_estimate_bookings: {
        Row: {
          business_id: string
          created_at: string
          customer_locale: string
          customer_user_id: string | null
          day_of_reminder_sent_at: string | null
          guest_email: string | null
          guest_first_name: string | null
          guest_last_name: string | null
          guest_phone: string | null
          ics_sequence: number
          id: string
          manage_token: string
          service_id: string | null
          service_name: string | null
          slot_end_at: string
          slot_start_at: string
          status: 'confirmed' | 'cancelled' | 'completed'
          updated_at: string
          visit_city: string | null
          visit_note: string | null
          visit_state: string | null
          visit_street: string | null
          visit_zip: string | null
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          customer_locale?: string
          customer_user_id?: string | null
          day_of_reminder_sent_at?: string | null
          guest_email?: string | null
          guest_first_name?: string | null
          guest_last_name?: string | null
          guest_phone?: string | null
          ics_sequence?: number
          id?: string
          manage_token?: string
          service_id?: string | null
          service_name?: string | null
          slot_end_at: string
          slot_start_at: string
          status?: 'confirmed' | 'cancelled' | 'completed'
          updated_at?: string
          visit_city?: string | null
          visit_note?: string | null
          visit_state?: string | null
          visit_street?: string | null
          visit_zip?: string | null
        }
        Update: {
          business_id?: string
          created_at?: string
          customer_locale?: string
          customer_user_id?: string | null
          day_of_reminder_sent_at?: string | null
          guest_email?: string | null
          guest_first_name?: string | null
          guest_last_name?: string | null
          guest_phone?: string | null
          ics_sequence?: number
          id?: string
          manage_token?: string
          service_id?: string | null
          service_name?: string | null
          slot_end_at?: string
          slot_start_at?: string
          status?: 'confirmed' | 'cancelled' | 'completed'
          updated_at?: string
          visit_city?: string | null
          visit_note?: string | null
          visit_state?: string | null
          visit_street?: string | null
          visit_zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_estimate_bookings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_estimate_bookings_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "pro_booking_services"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_estimate_view_tokens: {
        Row: {
          created_at: string
          estimate_id: string
          expires_at: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          estimate_id: string
          expires_at?: string
          id?: string
          token?: string
        }
        Update: {
          created_at?: string
          estimate_id?: string
          expires_at?: string
          id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_estimate_view_tokens_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_invoice_display_names: {
        Row: {
          created_at: string
          display_name: string
          id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          id?: string
          owner_id: string
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          owner_id?: string
        }
        Relationships: []
      }
      pro_invoice_settings: {
        Row: {
          company_address: string | null
          company_email: string | null
          company_phone: string | null
          company_tagline: string | null
          company_website: string | null
          created_at: string
          default_business_id: string | null
          default_display_name_id: string | null
          default_labor_cost_cents_per_hour: number | null
          default_note: string | null
          default_payment_terms: string | null
          footer_text: string | null
          invoice_prefix: string
          logo_url: string | null
          next_number: number
          next_po_number: number
          overhead_percent: number
          owner_id: string
          payment_instructions: string | null
          po_prefix: string
          reminder_message: string | null
          theme_color_hex: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company_address?: string | null
          company_email?: string | null
          company_phone?: string | null
          company_tagline?: string | null
          company_website?: string | null
          created_at?: string
          default_business_id?: string | null
          default_display_name_id?: string | null
          default_labor_cost_cents_per_hour?: number | null
          default_note?: string | null
          default_payment_terms?: string | null
          footer_text?: string | null
          invoice_prefix?: string
          logo_url?: string | null
          next_number?: number
          next_po_number?: number
          overhead_percent?: number
          owner_id: string
          payment_instructions?: string | null
          po_prefix?: string
          reminder_message?: string | null
          theme_color_hex?: string
          updated_at?: string
        }
        Update: {
          company_address?: string | null
          company_email?: string | null
          company_phone?: string | null
          company_tagline?: string | null
          company_website?: string | null
          created_at?: string
          default_business_id?: string | null
          default_display_name_id?: string | null
          default_labor_cost_cents_per_hour?: number | null
          default_note?: string | null
          default_payment_terms?: string | null
          footer_text?: string | null
          invoice_prefix?: string
          logo_url?: string | null
          next_number?: number
          next_po_number?: number
          overhead_percent?: number
          owner_id?: string
          payment_instructions?: string | null
          po_prefix?: string
          reminder_message?: string | null
          theme_color_hex?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_invoice_settings_default_business_id_fkey"
            columns: ["default_business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_invoice_settings_default_display_name_id_fkey"
            columns: ["default_display_name_id"]
            isOneToOne: false
            referencedRelation: "pro_invoice_display_names"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_invoice_view_tokens: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          invoice_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at?: string
          id?: string
          invoice_id: string
          token?: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          invoice_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_invoice_view_tokens_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_job_applications: {
        Row: {
          created_at: string
          id: string
          installer_id: string
          job_id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          installer_id: string
          job_id: string
          snapshot: NonNullable<Json>
        }
        Update: {
          created_at?: string
          id?: string
          installer_id?: string
          job_id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "pro_job_applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "pro_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_jobs: {
        Row: {
          business_id: string
          category: string
          city: string
          created_at: string
          description: string
          employment_type: 'full_time' | 'part_time' | 'contract' | 'hourly'
          id: string
          owner_id: string
          pay: string | null
          state: string
          title: string
          updated_at: string
          workplace_language: 'en' | 'es' | 'bilingual'
          workplace_type: 'on_site' | 'hybrid'
        }
        ComputedFields: never
        Insert: {
          business_id: string
          category: string
          city: string
          created_at?: string
          description: string
          employment_type: 'full_time' | 'part_time' | 'contract' | 'hourly'
          id?: string
          owner_id: string
          pay?: string | null
          state: string
          title: string
          updated_at?: string
          workplace_language: 'en' | 'es' | 'bilingual'
          workplace_type: 'on_site' | 'hybrid'
        }
        Update: {
          business_id?: string
          category?: string
          city?: string
          created_at?: string
          description?: string
          employment_type?: 'full_time' | 'part_time' | 'contract' | 'hourly'
          id?: string
          owner_id?: string
          pay?: string | null
          state?: string
          title?: string
          updated_at?: string
          workplace_language?: 'en' | 'es' | 'bilingual'
          workplace_type?: 'on_site' | 'hybrid'
        }
        Relationships: [
          {
            foreignKeyName: "pro_jobs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_jobsite_photo_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          owner_id: string
          photo_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          owner_id: string
          photo_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          owner_id?: string
          photo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_jobsite_photo_comments_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "pro_jobsite_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_jobsite_photo_tasks: {
        Row: {
          assignee_contact_id: string | null
          created_at: string
          done: boolean
          id: string
          owner_id: string
          photo_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          assignee_contact_id?: string | null
          created_at?: string
          done?: boolean
          id?: string
          owner_id: string
          photo_id: string
          title: string
        }
        Update: {
          assignee_contact_id?: string | null
          created_at?: string
          done?: boolean
          id?: string
          owner_id?: string
          photo_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_jobsite_photo_tasks_assignee_contact_id_fkey"
            columns: ["assignee_contact_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_jobsite_photo_tasks_photo_id_fkey"
            columns: ["photo_id"]
            isOneToOne: false
            referencedRelation: "pro_jobsite_photos"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_jobsite_photos: {
        Row: {
          accuracy_m: number | null
          caption: string | null
          created_at: string
          drive_file_id: string
          heading_deg: number | null
          hidden: boolean
          id: string
          is_cover: boolean
          latitude: number | null
          longitude: number | null
          owner_id: string
          paired_photo_id: string | null
          project_id: string
          tags: string[]
          taken_at: string
          trashed_at: string | null
        }
        ComputedFields: never
        Insert: {
          accuracy_m?: number | null
          caption?: string | null
          created_at?: string
          drive_file_id: string
          heading_deg?: number | null
          hidden?: boolean
          id?: string
          is_cover?: boolean
          latitude?: number | null
          longitude?: number | null
          owner_id: string
          paired_photo_id?: string | null
          project_id: string
          tags?: string[]
          taken_at?: string
          trashed_at?: string | null
        }
        Update: {
          accuracy_m?: number | null
          caption?: string | null
          created_at?: string
          drive_file_id?: string
          heading_deg?: number | null
          hidden?: boolean
          id?: string
          is_cover?: boolean
          latitude?: number | null
          longitude?: number | null
          owner_id?: string
          paired_photo_id?: string | null
          project_id?: string
          tags?: string[]
          taken_at?: string
          trashed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pro_jobsite_photos_drive_file_id_fkey"
            columns: ["drive_file_id"]
            isOneToOne: false
            referencedRelation: "pro_drive_files"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_jobsite_photos_paired_photo_id_fkey"
            columns: ["paired_photo_id"]
            isOneToOne: false
            referencedRelation: "pro_jobsite_photos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pro_jobsite_photos_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      pro_markets: {
        Row: {
          market: string
          owner_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          market?: string
          owner_id: string
          updated_at?: string
        }
        Update: {
          market?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pro_markets_market_fkey"
            columns: ["market"]
            isOneToOne: false
            referencedRelation: "catalog_markets"
            referencedColumns: ["slug"]
          },
        ]
      }
      pro_probot_settings: {
        Row: {
          brief_enabled: boolean
          brief_hour: number
          estimate_days: number
          invoice_days: number
          owner_id: string
          project_cards: boolean
          project_start_days: number
          push_enabled: boolean
          time_zone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brief_enabled?: boolean
          brief_hour?: number
          estimate_days?: number
          invoice_days?: number
          owner_id: string
          project_cards?: boolean
          project_start_days?: number
          push_enabled?: boolean
          time_zone?: string
          updated_at?: string
        }
        Update: {
          brief_enabled?: boolean
          brief_hour?: number
          estimate_days?: number
          invoice_days?: number
          owner_id?: string
          project_cards?: boolean
          project_start_days?: number
          push_enabled?: boolean
          time_zone?: string
          updated_at?: string
        }
        Relationships: []
      }
      pro_products: {
        Row: {
          brand: string
          created_at: string
          description: string
          id: string
          image_url: string | null
          name: string
          product_type: string
          published: boolean
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          brand?: string
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          name: string
          product_type?: string
          published?: boolean
          slug: string
          updated_at?: string
        }
        Update: {
          brand?: string
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          name?: string
          product_type?: string
          published?: boolean
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      pro_recurring_blocks: {
        Row: {
          created_at: string
          end_time: string
          ends_on: string | null
          every_weeks: number
          id: string
          note: string | null
          owner_id: string
          start_time: string
          starts_on: string
          updated_at: string
          weekdays: number[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          ends_on?: string | null
          every_weeks?: number
          id?: string
          note?: string | null
          owner_id: string
          start_time: string
          starts_on?: string
          updated_at?: string
          weekdays: number[]
        }
        Update: {
          created_at?: string
          end_time?: string
          ends_on?: string | null
          every_weeks?: number
          id?: string
          note?: string | null
          owner_id?: string
          start_time?: string
          starts_on?: string
          updated_at?: string
          weekdays?: number[]
        }
        Relationships: []
      }
      pro_resumes: {
        Row: {
          city: string
          created_at: string
          education: NonNullable<Json>
          email: string
          experience: NonNullable<Json>
          full_name: string
          headline: string
          id: string
          phone: string
          skills: NonNullable<Json>
          state: string
          summary: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string
          created_at?: string
          education?: NonNullable<Json>
          email?: string
          experience?: NonNullable<Json>
          full_name?: string
          headline?: string
          id?: string
          phone?: string
          skills?: NonNullable<Json>
          state?: string
          summary?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string
          created_at?: string
          education?: NonNullable<Json>
          email?: string
          experience?: NonNullable<Json>
          full_name?: string
          headline?: string
          id?: string
          phone?: string
          skills?: NonNullable<Json>
          state?: string
          summary?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pro_trade_activations: {
        Row: {
          activated_at: string
          trade: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          trade: string
          user_id: string
        }
        Update: {
          activated_at?: string
          trade?: string
          user_id?: string
        }
        Relationships: []
      }
      probot_agent_steps: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          input: Json | null
          latency_ms: number
          message_id: string | null
          output: Json | null
          status: 'ok' | 'needs_confirm' | 'confirmed' | 'failed' | 'fallback'
          step_index: number
          tool_name: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          input?: Json | null
          latency_ms?: number
          message_id?: string | null
          output?: Json | null
          status: 'ok' | 'needs_confirm' | 'confirmed' | 'failed' | 'fallback'
          step_index: number
          tool_name: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          input?: Json | null
          latency_ms?: number
          message_id?: string | null
          output?: Json | null
          status?: 'ok' | 'needs_confirm' | 'confirmed' | 'failed' | 'fallback'
          step_index?: number
          tool_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "probot_agent_steps_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "probot_conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "probot_agent_steps_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "probot_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      probot_chats: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          profile_key: string
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          profile_key?: string
          title?: string | null
          updated_at?: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          profile_key?: string
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "probot_chats_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "probot_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      probot_conversations: {
        Row: {
          agent_paused_at: string | null
          created_at: string
          id: string
          updated_at: string
          user_id: string | null
          visitor_display_name: string | null
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          agent_paused_at?: string | null
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string | null
          visitor_display_name?: string | null
          visitor_id: string
        }
        Update: {
          agent_paused_at?: string | null
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string | null
          visitor_display_name?: string | null
          visitor_id?: string
        }
        Relationships: []
      }
      probot_followups: {
        Row: {
          acted_at: string | null
          created_at: string
          estimate_id: string | null
          id: string
          invoice_id: string | null
          kind: string
          message_id: string | null
          owner_id: string
          project_id: string | null
          snoozed_until: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          acted_at?: string | null
          created_at?: string
          estimate_id?: string | null
          id?: string
          invoice_id?: string | null
          kind: string
          message_id?: string | null
          owner_id: string
          project_id?: string | null
          snoozed_until?: string | null
          status?: string
        }
        Update: {
          acted_at?: string | null
          created_at?: string
          estimate_id?: string | null
          id?: string
          invoice_id?: string | null
          kind?: string
          message_id?: string | null
          owner_id?: string
          project_id?: string | null
          snoozed_until?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "probot_followups_estimate_id_fkey"
            columns: ["estimate_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_estimates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "probot_followups_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "probot_followups_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "probot_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "probot_followups_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "pro_crm_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      probot_hub_reply_locks: {
        Row: {
          conversation_id: string
          expires_at: string
          locked_at: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          expires_at: string
          locked_at?: string
        }
        Update: {
          conversation_id?: string
          expires_at?: string
          locked_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "probot_hub_reply_locks_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: true
            referencedRelation: "probot_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      probot_memories: {
        Row: {
          created_at: string
          fact: string
          id: string
          profile_mode: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fact: string
          id?: string
          profile_mode?: string
          user_id: string
        }
        Update: {
          created_at?: string
          fact?: string
          id?: string
          profile_mode?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "probot_memories_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      probot_messages: {
        Row: {
          admin_sent_as: string | null
          admin_user_id: string | null
          attachments: NonNullable<Json>
          body: string
          business_id: string | null
          chat_id: string | null
          conversation_id: string
          created_at: string
          id: string
          payload: Json | null
          reactions: NonNullable<Json>
          read_at: string | null
          reply_to: Json | null
          sender: 'visitor' | 'admin'
        }
        ComputedFields: never
        Insert: {
          admin_sent_as?: string | null
          admin_user_id?: string | null
          attachments?: NonNullable<Json>
          body: string
          business_id?: string | null
          chat_id?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          payload?: Json | null
          reactions?: NonNullable<Json>
          read_at?: string | null
          reply_to?: Json | null
          sender: 'visitor' | 'admin'
        }
        Update: {
          admin_sent_as?: string | null
          admin_user_id?: string | null
          attachments?: NonNullable<Json>
          body?: string
          business_id?: string | null
          chat_id?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          payload?: Json | null
          reactions?: NonNullable<Json>
          read_at?: string | null
          reply_to?: Json | null
          sender?: 'visitor' | 'admin'
        }
        Relationships: [
          {
            foreignKeyName: "probot_messages_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "probot_messages_chat_id_fkey"
            columns: ["chat_id"]
            isOneToOne: false
            referencedRelation: "probot_chats"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "probot_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "probot_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      probot_morning_runs: {
        Row: {
          created_at: string
          owner_id: string
          run_date: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          owner_id: string
          run_date: string
        }
        Update: {
          created_at?: string
          owner_id?: string
          run_date?: string
        }
        Relationships: []
      }
      probot_reply_traces: {
        Row: {
          conversation_id: string
          created_at: string
          id: string
          latency_ms: number
          model: string
          outcome: 'model' | 'fallback'
          playbook_attached: boolean
          provider: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          created_at?: string
          id?: string
          latency_ms: number
          model: string
          outcome: 'model' | 'fallback'
          playbook_attached: boolean
          provider: string
        }
        Update: {
          conversation_id?: string
          created_at?: string
          id?: string
          latency_ms?: number
          model?: string
          outcome?: 'model' | 'fallback'
          playbook_attached?: boolean
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "probot_reply_traces_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "probot_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      product_images: {
        Row: {
          image_id: number
          image_path: string
          variant_id: number
        }
        ComputedFields: never
        Insert: {
          image_id?: number
          image_path: string
          variant_id: number
        }
        Update: {
          image_id?: number
          image_path?: string
          variant_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_images_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["variant_id"]
          },
        ]
      }
      product_specs: {
        Row: {
          base_product_id: number
          sort_order: number
          spec_id: number
          spec_name: string
          spec_value: string
        }
        ComputedFields: never
        Insert: {
          base_product_id: number
          sort_order?: number
          spec_id?: number
          spec_name: string
          spec_value: string
        }
        Update: {
          base_product_id?: number
          sort_order?: number
          spec_id?: number
          spec_name?: string
          spec_value?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_specs_base_product_id_fkey"
            columns: ["base_product_id"]
            isOneToOne: false
            referencedRelation: "base_products"
            referencedColumns: ["base_product_id"]
          },
        ]
      }
      product_variants: {
        Row: {
          base_product_id: number
          color_id: number | null
          layer_pallet: number
          lnft_pallet: number
          pcs_pallet: number
          product_name: string
          size: string
          sqft_layer: number
          sqft_pallet: number
          thickness_id: number | null
          variant_id: number
        }
        ComputedFields: never
        Insert: {
          base_product_id: number
          color_id?: number | null
          layer_pallet?: number
          lnft_pallet?: number
          pcs_pallet?: number
          product_name?: string
          size?: string
          sqft_layer?: number
          sqft_pallet?: number
          thickness_id?: number | null
          variant_id?: number
        }
        Update: {
          base_product_id?: number
          color_id?: number | null
          layer_pallet?: number
          lnft_pallet?: number
          pcs_pallet?: number
          product_name?: string
          size?: string
          sqft_layer?: number
          sqft_pallet?: number
          thickness_id?: number | null
          variant_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_base_product_id_fkey"
            columns: ["base_product_id"]
            isOneToOne: false
            referencedRelation: "base_products"
            referencedColumns: ["base_product_id"]
          },
          {
            foreignKeyName: "product_variants_color_id_fkey"
            columns: ["color_id"]
            isOneToOne: false
            referencedRelation: "colors"
            referencedColumns: ["color_id"]
          },
          {
            foreignKeyName: "product_variants_thickness_id_fkey"
            columns: ["thickness_id"]
            isOneToOne: false
            referencedRelation: "thicknesses"
            referencedColumns: ["thickness_id"]
          },
        ]
      }
      profiles: {
        Row: {
          account_setup_pending: boolean
          business_id: string | null
          company_role: string | null
          company_role_other: string | null
          created_at: string
          email_verified_at: string | null
          first_name: string | null
          id: string
          last_name: string | null
          phone: string | null
          phone_digits: string | null
          preferred_locale: string | null
          referral: string | null
          referral_other: string | null
          terms_accepted_at: string | null
          updated_at: string
          user_picture: string | null
          verified_email: string | null
        }
        ComputedFields: never
        Insert: {
          account_setup_pending?: boolean
          business_id?: string | null
          company_role?: string | null
          company_role_other?: string | null
          created_at?: string
          email_verified_at?: string | null
          first_name?: string | null
          id: string
          last_name?: string | null
          phone?: string | null
          phone_digits?: never
          preferred_locale?: string | null
          referral?: string | null
          referral_other?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
          user_picture?: string | null
          verified_email?: string | null
        }
        Update: {
          account_setup_pending?: boolean
          business_id?: string | null
          company_role?: string | null
          company_role_other?: string | null
          created_at?: string
          email_verified_at?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          phone_digits?: never
          preferred_locale?: string | null
          referral?: string | null
          referral_other?: string | null
          terms_accepted_at?: string | null
          updated_at?: string
          user_picture?: string | null
          verified_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      qr_codes: {
        Row: {
          code: string
          created_at: string
          destination: string
          id: string
          kind: 'site' | 'card' | 'extra'
          label: string
          last_scanned_at: string | null
          owner_id: string | null
          scan_count: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          destination: string
          id?: string
          kind: 'site' | 'card' | 'extra'
          label: string
          last_scanned_at?: string | null
          owner_id?: string | null
          scan_count?: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          destination?: string
          id?: string
          kind?: 'site' | 'card' | 'extra'
          label?: string
          last_scanned_at?: string | null
          owner_id?: string | null
          scan_count?: number
          updated_at?: string
        }
        Relationships: []
      }
      qr_scans: {
        Row: {
          device: 'phone' | 'tablet' | 'computer'
          id: string
          qr_code_id: string
          scanned_at: string
          visitor_hash: string
        }
        ComputedFields: never
        Insert: {
          device: 'phone' | 'tablet' | 'computer'
          id?: string
          qr_code_id: string
          scanned_at?: string
          visitor_hash: string
        }
        Update: {
          device?: 'phone' | 'tablet' | 'computer'
          id?: string
          qr_code_id?: string
          scanned_at?: string
          visitor_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "qr_scans_qr_code_id_fkey"
            columns: ["qr_code_id"]
            isOneToOne: false
            referencedRelation: "qr_codes"
            referencedColumns: ["id"]
          },
        ]
      }
      realtor_properties: {
        Row: {
          baths: number | null
          beds: number | null
          business_id: string | null
          city: string | null
          created_at: string
          description: string | null
          display_order: number
          id: string
          image_url: string | null
          owner_id: string
          price_cents: number | null
          show_on_profile: boolean
          sqft: number | null
          state: string | null
          status: string
          street_address: string | null
          title: string
          updated_at: string
          zip_code: string | null
        }
        ComputedFields: never
        Insert: {
          baths?: number | null
          beds?: number | null
          business_id?: string | null
          city?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          image_url?: string | null
          owner_id: string
          price_cents?: number | null
          show_on_profile?: boolean
          sqft?: number | null
          state?: string | null
          status?: string
          street_address?: string | null
          title: string
          updated_at?: string
          zip_code?: string | null
        }
        Update: {
          baths?: number | null
          beds?: number | null
          business_id?: string | null
          city?: string | null
          created_at?: string
          description?: string | null
          display_order?: number
          id?: string
          image_url?: string | null
          owner_id?: string
          price_cents?: number | null
          show_on_profile?: boolean
          sqft?: number | null
          state?: string | null
          status?: string
          street_address?: string | null
          title?: string
          updated_at?: string
          zip_code?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "realtor_properties_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_options: {
        Row: {
          asks_for_name: boolean
          created_at: string
          id: string
          label: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          asks_for_name?: boolean
          created_at?: string
          id?: string
          label: string
          sort_order?: number
        }
        Update: {
          asks_for_name?: boolean
          created_at?: string
          id?: string
          label?: string
          sort_order?: number
        }
        Relationships: []
      }
      saved_businesses: {
        Row: {
          business_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_businesses_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      stripe_connect_accounts: {
        Row: {
          business_id: string | null
          charges_enabled: boolean
          created_at: string
          details_submitted: boolean
          id: string
          owner_id: string
          payouts_enabled: boolean
          stripe_account_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          id?: string
          owner_id: string
          payouts_enabled?: boolean
          stripe_account_id: string
          updated_at?: string
        }
        Update: {
          business_id?: string | null
          charges_enabled?: boolean
          created_at?: string
          details_submitted?: boolean
          id?: string
          owner_id?: string
          payouts_enabled?: boolean
          stripe_account_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stripe_connect_accounts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stripe_connect_accounts_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string
          created_at: string
          id: number
          latitude: number | null
          logo: string | null
          longitude: number | null
          materials: string[]
          name: string
          phone: string
          supplier_type: string
          updated_at: string
          website: string
        }
        ComputedFields: never
        Insert: {
          address?: string
          created_at?: string
          id: number
          latitude?: number | null
          logo?: string | null
          longitude?: number | null
          materials?: string[]
          name: string
          phone?: string
          supplier_type: string
          updated_at?: string
          website?: string
        }
        Update: {
          address?: string
          created_at?: string
          id?: number
          latitude?: number | null
          logo?: string | null
          longitude?: number | null
          materials?: string[]
          name?: string
          phone?: string
          supplier_type?: string
          updated_at?: string
          website?: string
        }
        Relationships: []
      }
      thicknesses: {
        Row: {
          thickness_id: number
          thickness_in: string
          thickness_mm: string
        }
        ComputedFields: never
        Insert: {
          thickness_id?: number
          thickness_in: string
          thickness_mm: string
        }
        Update: {
          thickness_id?: number
          thickness_in?: string
          thickness_mm?: string
        }
        Relationships: []
      }
      trade_catalog_items: {
        Row: {
          also_trades: string[]
          base_product_id: number | null
          brand: string
          category: string | null
          collection: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          kind: string
          name: string
          region: string
          scientific_name: string | null
          sort_order: number
          specs: NonNullable<Json>
          trade: string
          typical_price_cents: number | null
          unit: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          also_trades?: string[]
          base_product_id?: number | null
          brand?: string
          category?: string | null
          collection?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          kind: string
          name: string
          region?: string
          scientific_name?: string | null
          sort_order?: number
          specs?: NonNullable<Json>
          trade: string
          typical_price_cents?: number | null
          unit?: string
          updated_at?: string
        }
        Update: {
          also_trades?: string[]
          base_product_id?: number | null
          brand?: string
          category?: string | null
          collection?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          kind?: string
          name?: string
          region?: string
          scientific_name?: string | null
          sort_order?: number
          specs?: NonNullable<Json>
          trade?: string
          typical_price_cents?: number | null
          unit?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          activated_at: string | null
          created_at: string
          deactivated_at: string | null
          id: string
          is_active: boolean | null
          role: 'customer' | 'contractor' | 'realtor' | 'installer' | 'handyman'
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          created_at?: string
          deactivated_at?: string | null
          id?: string
          is_active?: boolean | null
          role: 'customer' | 'contractor' | 'realtor' | 'installer' | 'handyman'
          user_id: string
        }
        Update: {
          activated_at?: string | null
          created_at?: string
          deactivated_at?: string | null
          id?: string
          is_active?: boolean | null
          role?: 'customer' | 'contractor' | 'realtor' | 'installer' | 'handyman'
          user_id?: string
        }
        Relationships: []
      }
      visitor_push_subscriptions: {
        Row: {
          auth: string
          conversation_id: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          conversation_id: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          visitor_id: string
        }
        Update: {
          auth?: string
          conversation_id?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "visitor_push_subscriptions_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "probot_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_api: {
        Args: { p_action: string; p_payload: Json; p_token: string }
        Returns: Json
      }
      claim_hub_reply: {
        Args: { p_conversation_id: string; p_ttl_ms?: number }
        Returns: boolean
      }
      cleanup_expired_csrf_tokens: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      cleanup_expired_password_reset_attempts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      consume_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_ms: number }
        Returns: Json
      }
      directory_list_text: { Args: { value: Json }; Returns: string }
      hub_customer_contact_by_email: {
        Args: { p_email: string }
        Returns: Json
      }
      hub_feed_personal_city: { Args: { p_user: string }; Returns: string }
      hub_feed_pro: {
        Args: { p_owner: string }
        Returns: Record<string, unknown>
      }
      hub_feed_record_business: { Args: { p_id: string }; Returns: undefined }
      hub_feed_record_crm_estimate: {
        Args: { p_at: string; p_id: string; p_kind: string }
        Returns: undefined
      }
      hub_feed_record_feedback: { Args: { p_id: string }; Returns: undefined }
      hub_feed_record_hub_estimate: {
        Args: { p_id: string }
        Returns: undefined
      }
      hub_feed_record_profile: { Args: { p_id: string }; Returns: undefined }
      hub_feed_record_project_start: {
        Args: { p_id: string }
        Returns: undefined
      }
      hub_feed_row_is_hub_member: {
        Args: { p_actor: string; p_kind: string; p_target: string }
        Returns: boolean
      }
      hub_feed_short_full_name: { Args: { p_name: string }; Returns: string }
      hub_feed_short_name: {
        Args: { p_first: string; p_last: string }
        Returns: string
      }
      hub_feed_sync_crm_customer: {
        Args: { p_customer: string }
        Returns: undefined
      }
      hub_feed_sync_project_photos: {
        Args: { p_project: string }
        Returns: undefined
      }
      list_directory_business_ids: {
        Args: {
          category_name: string
          license_types: string[]
          lim: number
          off: number
          search: string
        }
        Returns: {
          id: string
          total_count: number
        }[]
      }
      next_display_id: {
        Args: {
          p_created_at?: string
          p_entity_code: string
          p_owner_id?: string
        }
        Returns: string
      }
      pro_drive_owns_owner: {
        Args: { p_owner_id: string; p_owner_type: string }
        Returns: boolean
      }
      probot_business_chats: {
        Args: { p_business_id: string }
        Returns: {
          conversation_id: string
          first_visitor_at: string
          first_visitor_body: string
          last_at: string
          last_attachments: Json
          last_body: string
          last_read_at: string
          last_sender: string
          unread: number
          user_id: string
          visitor_display_name: string
          visitor_id: string
        }[]
      }
      probot_owns_business: {
        Args: { p_business_id: string }
        Returns: boolean
      }
      probot_owns_conversation: {
        Args: { p_conversation_id: string }
        Returns: boolean
      }
      probot_personal_chats: {
        Args: { p_user_id: string }
        Returns: {
          business_id: string
          last_at: string
          last_attachments: Json
          last_body: string
          last_read_at: string
          last_sender: string
          unread: number
        }[]
      }
      record_qr_scan: {
        Args: { p_code: string; p_device: string; p_visitor: string }
        Returns: string
      }
      release_hub_reply: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      revoke_other_sessions: {
        Args: { p_keep_session_id: string; p_user_id: string }
        Returns: number
      }
      search_directory_pros: {
        Args: {
          city?: string
          exact_terms?: string[]
          max_rows?: number
          phrase?: string
          prefix_terms: string[]
        }
        Returns: {
          business_id: string
          matched_in: string[]
          matches_all: boolean
          rank: number
        }[]
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      sync_base_product_to_catalog: {
        Args: { p_id: number }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type ProfileInsert = Database['public']['Tables']['profiles']['Insert'];
export type ProfileUpdate = Database['public']['Tables']['profiles']['Update'];

export type UserRole = Database['public']['Tables']['user_roles']['Row'];
export type UserRoleInsert = Database['public']['Tables']['user_roles']['Insert'];
export type UserRoleUpdate = Database['public']['Tables']['user_roles']['Update'];

export type InvitationCode = Database['public']['Tables']['invitation_codes']['Row'];
export type InvitationCodeInsert = Database['public']['Tables']['invitation_codes']['Insert'];
export type InvitationCodeUpdate = Database['public']['Tables']['invitation_codes']['Update'];

export type Address = Database['public']['Tables']['addresses']['Row'];
export type AddressInsert = Database['public']['Tables']['addresses']['Insert'];
export type AddressUpdate = Database['public']['Tables']['addresses']['Update'];

export type Business = Database['public']['Tables']['businesses']['Row'];
export type BusinessInsert = Database['public']['Tables']['businesses']['Insert'];
export type BusinessUpdate = Database['public']['Tables']['businesses']['Update'];

export type License = Database['public']['Tables']['licenses']['Row'];
export type LicenseInsert = Database['public']['Tables']['licenses']['Insert'];
export type LicenseUpdate = Database['public']['Tables']['licenses']['Update'];

export type Estimate = Database['public']['Tables']['estimates']['Row'];
export type EstimateInsert = Database['public']['Tables']['estimates']['Insert'];
export type EstimateUpdate = Database['public']['Tables']['estimates']['Update'];

export type IncomingEmail = Database['public']['Tables']['incoming_emails']['Row'];
export type IncomingEmailInsert = Database['public']['Tables']['incoming_emails']['Insert'];
export type IncomingEmailUpdate = Database['public']['Tables']['incoming_emails']['Update'];

export type ProInvoiceSettings = Database['public']['Tables']['pro_invoice_settings']['Row'];
export type ProInvoiceSettingsInsert = Database['public']['Tables']['pro_invoice_settings']['Insert'];
export type ProInvoiceSettingsUpdate = Database['public']['Tables']['pro_invoice_settings']['Update'];

export type ProCrmInvoice = Database['public']['Tables']['pro_crm_invoices']['Row'];
export type ProCrmInvoiceInsert = Database['public']['Tables']['pro_crm_invoices']['Insert'];
export type ProCrmInvoiceUpdate = Database['public']['Tables']['pro_crm_invoices']['Update'];
