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
      activity_dossiers: {
        Row: {
          booking_id: string
          completed_at: string | null
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          expires_at: string | null
          id: string
          participants: NonNullable<Json>
          rgpd_accepted_at: string | null
          sent_at: string | null
          status: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          completed_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          participants?: NonNullable<Json>
          rgpd_accepted_at?: string | null
          sent_at?: string | null
          status?: string
          token?: string
          updated_at?: string
        }
        Update: {
          booking_id?: string
          completed_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          id?: string
          participants?: NonNullable<Json>
          rgpd_accepted_at?: string | null
          sent_at?: string | null
          status?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_dossiers_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_event_bookings: {
        Row: {
          booking_id: string
          created_at: string
          event_id: string
          hold_expires_at: string | null
          id: string
          participants: number
          state: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          event_id: string
          hold_expires_at?: string | null
          id?: string
          participants: number
          state?: string
          updated_at?: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          event_id?: string
          hold_expires_at?: string | null
          id?: string
          participants?: number
          state?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "activity_event_bookings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_event_bookings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "activity_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_event_bookings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "activity_events_public"
            referencedColumns: ["id"]
          },
        ]
      }
      activity_events: {
        Row: {
          capacity_total: number
          catalog_snapshot: Json | null
          category: string
          created_at: string
          created_by: string | null
          ends_at: string | null
          event_type: string
          guide_name: string | null
          id: string
          latitude: number | null
          longitude: number | null
          meeting_point_private: string | null
          meeting_point_public: string | null
          notes: string | null
          price_cents: number | null
          rules: string | null
          seats_reserved: number
          slug: string
          starts_at: string
          status: string
          steps: string | null
          title: string
          updated_at: string
          whatsapp_group_url: string | null
        }
        ComputedFields: never
        Insert: {
          capacity_total?: number
          catalog_snapshot?: Json | null
          category: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          event_type?: string
          guide_name?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          meeting_point_private?: string | null
          meeting_point_public?: string | null
          notes?: string | null
          price_cents?: number | null
          rules?: string | null
          seats_reserved?: number
          slug: string
          starts_at: string
          status?: string
          steps?: string | null
          title: string
          updated_at?: string
          whatsapp_group_url?: string | null
        }
        Update: {
          capacity_total?: number
          catalog_snapshot?: Json | null
          category?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          event_type?: string
          guide_name?: string | null
          id?: string
          latitude?: number | null
          longitude?: number | null
          meeting_point_private?: string | null
          meeting_point_public?: string | null
          notes?: string | null
          price_cents?: number | null
          rules?: string | null
          seats_reserved?: number
          slug?: string
          starts_at?: string
          status?: string
          steps?: string | null
          title?: string
          updated_at?: string
          whatsapp_group_url?: string | null
        }
        Relationships: []
      }
      activity_sheets: {
        Row: {
          accepted_at: string | null
          booking_id: string | null
          contact_id: string | null
          content: NonNullable<Json>
          created_at: string
          created_by: string | null
          expires_at: string | null
          first_viewed_at: string | null
          id: string
          sent_at: string | null
          short_code: string | null
          status: string
          token: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          booking_id?: string | null
          contact_id?: string | null
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          first_viewed_at?: string | null
          id?: string
          sent_at?: string | null
          short_code?: string | null
          status?: string
          token?: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          accepted_at?: string | null
          booking_id?: string | null
          contact_id?: string | null
          content?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          expires_at?: string | null
          first_viewed_at?: string | null
          id?: string
          sent_at?: string | null
          short_code?: string | null
          status?: string
          token?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "activity_sheets_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_sheets_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_publications: {
        Row: {
          piece_id: string
          published_at: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          piece_id: string
          published_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          piece_id?: string
          published_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blog_publications_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: true
            referencedRelation: "blog_posts_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blog_publications_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: true
            referencedRelation: "editorial_pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          activity: string
          admin_notes: string | null
          contact: string
          contact_id: string | null
          created_at: string
          discount_cents: number
          discount_percent: number
          email: string | null
          event_id: string | null
          experience_level: string | null
          id: string
          message: string | null
          name: string | null
          number_of_people: string | null
          paid_amount_cents: number | null
          paid_at: string | null
          payment_email: string | null
          payment_environment: string | null
          payment_reference: string | null
          phone: string | null
          preferred_date: string | null
          rgpd_accepted_at: string | null
          status: string
          updated_at: string
          sync_booking_contact: string | null
        }
        ComputedFields: "sync_booking_contact"
        Insert: {
          activity: string
          admin_notes?: string | null
          contact: string
          contact_id?: string | null
          created_at?: string
          discount_cents?: number
          discount_percent?: number
          email?: string | null
          event_id?: string | null
          experience_level?: string | null
          id?: string
          message?: string | null
          name?: string | null
          number_of_people?: string | null
          paid_amount_cents?: number | null
          paid_at?: string | null
          payment_email?: string | null
          payment_environment?: string | null
          payment_reference?: string | null
          phone?: string | null
          preferred_date?: string | null
          rgpd_accepted_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          activity?: string
          admin_notes?: string | null
          contact?: string
          contact_id?: string | null
          created_at?: string
          discount_cents?: number
          discount_percent?: number
          email?: string | null
          event_id?: string | null
          experience_level?: string | null
          id?: string
          message?: string | null
          name?: string | null
          number_of_people?: string | null
          paid_amount_cents?: number | null
          paid_at?: string | null
          payment_email?: string | null
          payment_environment?: string | null
          payment_reference?: string | null
          phone?: string | null
          preferred_date?: string | null
          rgpd_accepted_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "activity_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "activity_events_public"
            referencedColumns: ["id"]
          },
        ]
      }
      business_settings: {
        Row: {
          accident_policy: string | null
          address: string | null
          contact_email: string | null
          contact_phone: string | null
          id: boolean
          insurer: string | null
          legal_name: string | null
          rc_policy: string | null
          tax_id: string | null
          tourism_registry: string | null
          trade_name: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accident_policy?: string | null
          address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          id?: boolean
          insurer?: string | null
          legal_name?: string | null
          rc_policy?: string | null
          tax_id?: string | null
          tourism_registry?: string | null
          trade_name?: string | null
          updated_at?: string
        }
        Update: {
          accident_policy?: string | null
          address?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          id?: boolean
          insurer?: string | null
          legal_name?: string | null
          rc_policy?: string | null
          tax_id?: string | null
          tourism_registry?: string | null
          trade_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      catalog_entries: {
        Row: {
          created_at: string
          data: NonNullable<Json>
          key: string
          photos: string[]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: NonNullable<Json>
          key: string
          photos?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          data?: NonNullable<Json>
          key?: string
          photos?: string[]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      consent_records: {
        Row: {
          action: string
          consent_text: string | null
          consent_version: string | null
          id: string
          ip: string | null
          occurred_at: string
          subscriber_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          consent_text?: string | null
          consent_version?: string | null
          id?: string
          ip?: string | null
          occurred_at?: string
          subscriber_id: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          consent_text?: string | null
          consent_version?: string | null
          id?: string
          ip?: string | null
          occurred_at?: string
          subscriber_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consent_records_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "newsletter_subscribers"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_events: {
        Row: {
          author_id: string | null
          body: string | null
          booking_id: string | null
          contact_id: string
          created_at: string
          id: string
          kind: string
          occurred_at: string
          origin: string
          payment_request_id: string | null
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body?: string | null
          booking_id?: string | null
          contact_id: string
          created_at?: string
          id?: string
          kind: string
          occurred_at?: string
          origin?: string
          payment_request_id?: string | null
        }
        Update: {
          author_id?: string | null
          body?: string | null
          booking_id?: string | null
          contact_id?: string
          created_at?: string
          id?: string
          kind?: string
          occurred_at?: string
          origin?: string
          payment_request_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contact_events_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_events_payment_request_id_fkey"
            columns: ["payment_request_id"]
            isOneToOne: false
            referencedRelation: "payment_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_submissions: {
        Row: {
          activities_interest: string[]
          admin_notes: string | null
          client_type: string | null
          contact_preference: string | null
          contacto: string
          created_at: string
          created_by: string | null
          desired_dates: string | null
          email: string | null
          email_normalized: string | null
          experience_level: string | null
          goal: string | null
          id: string
          interes: string
          marketing_consent_at: string | null
          mensaje: string | null
          next_action: string | null
          next_action_at: string | null
          nombre: string
          paid_amount_cents: number | null
          paid_at: string | null
          participants: number | null
          payment_reference: string | null
          personas: string | null
          phone: string | null
          phone_normalized: string | null
          pipeline_stage: string
          priority: string | null
          recommended_service: string | null
          rgpd_accepted_at: string | null
          source: string | null
          status: string
          tags: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activities_interest?: string[]
          admin_notes?: string | null
          client_type?: string | null
          contact_preference?: string | null
          contacto: string
          created_at?: string
          created_by?: string | null
          desired_dates?: string | null
          email?: string | null
          email_normalized?: string | null
          experience_level?: string | null
          goal?: string | null
          id?: string
          interes: string
          marketing_consent_at?: string | null
          mensaje?: string | null
          next_action?: string | null
          next_action_at?: string | null
          nombre: string
          paid_amount_cents?: number | null
          paid_at?: string | null
          participants?: number | null
          payment_reference?: string | null
          personas?: string | null
          phone?: string | null
          phone_normalized?: string | null
          pipeline_stage?: string
          priority?: string | null
          recommended_service?: string | null
          rgpd_accepted_at?: string | null
          source?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Update: {
          activities_interest?: string[]
          admin_notes?: string | null
          client_type?: string | null
          contact_preference?: string | null
          contacto?: string
          created_at?: string
          created_by?: string | null
          desired_dates?: string | null
          email?: string | null
          email_normalized?: string | null
          experience_level?: string | null
          goal?: string | null
          id?: string
          interes?: string
          marketing_consent_at?: string | null
          mensaje?: string | null
          next_action?: string | null
          next_action_at?: string | null
          nombre?: string
          paid_amount_cents?: number | null
          paid_at?: string | null
          participants?: number | null
          payment_reference?: string | null
          personas?: string | null
          phone?: string | null
          phone_normalized?: string | null
          pipeline_stage?: string
          priority?: string | null
          recommended_service?: string | null
          rgpd_accepted_at?: string | null
          source?: string | null
          status?: string
          tags?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      customer_contact_links: {
        Row: {
          contact_id: string
          id: string
          linked_at: string
          linked_by: string | null
          revoked_at: string | null
          revoked_by: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id: string
          id?: string
          linked_at?: string
          linked_by?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          user_id: string
        }
        Update: {
          contact_id?: string
          id?: string
          linked_at?: string
          linked_by?: string | null
          revoked_at?: string | null
          revoked_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_contact_links_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_link_requests: {
        Row: {
          contact_id: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          requested_name: string
          requested_phone: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          contact_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          requested_name: string
          requested_phone?: string | null
          status?: string
          user_id: string
        }
        Update: {
          contact_id?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          requested_name?: string
          requested_phone?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_link_requests_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_payment_link_requests: {
        Row: {
          booking_id: string
          created_at: string
          environment: string
          id: string
          resolved_at: string | null
          resolved_by: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          environment: string
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id: string
        }
        Update: {
          booking_id?: string
          created_at?: string
          environment?: string
          id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payment_link_requests_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_profiles: {
        Row: {
          created_at: string
          full_name: string
          interests: string[]
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string
          interests?: string[]
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          full_name?: string
          interests?: string[]
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      deposit_intents: {
        Row: {
          booking_id: string
          created_at: string
          id: string
          payload_hash: string
          payment_request_id: string
          recovery_hash: string | null
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          created_at?: string
          id: string
          payload_hash: string
          payment_request_id: string
          recovery_hash?: string | null
        }
        Update: {
          booking_id?: string
          created_at?: string
          id?: string
          payload_hash?: string
          payment_request_id?: string
          recovery_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deposit_intents_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_intents_payment_request_id_fkey"
            columns: ["payment_request_id"]
            isOneToOne: false
            referencedRelation: "payment_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      editorial_pieces: {
        Row: {
          author_bio: string
          author_name: string
          category: string
          content: string
          created_at: string
          created_by: string | null
          excerpt: string
          featured_image: string
          id: string
          meta_description: string
          meta_title: string
          slug: string
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_bio?: string
          author_name?: string
          category?: string
          content?: string
          created_at?: string
          created_by?: string | null
          excerpt?: string
          featured_image?: string
          id?: string
          meta_description?: string
          meta_title?: string
          slug: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Update: {
          author_bio?: string
          author_name?: string
          category?: string
          content?: string
          created_at?: string
          created_by?: string | null
          excerpt?: string
          featured_image?: string
          id?: string
          meta_description?: string
          meta_title?: string
          slug?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      event_dossiers: {
        Row: {
          completed_at: string | null
          content: NonNullable<Json>
          created_at: string
          event_id: string
          expires_at: string | null
          id: string
          participants: NonNullable<Json>
          rgpd_accepted_at: string | null
          sent_at: string | null
          status: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          event_id: string
          expires_at?: string | null
          id?: string
          participants?: NonNullable<Json>
          rgpd_accepted_at?: string | null
          sent_at?: string | null
          status?: string
          token?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          event_id?: string
          expires_at?: string | null
          id?: string
          participants?: NonNullable<Json>
          rgpd_accepted_at?: string | null
          sent_at?: string | null
          status?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_dossiers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "activity_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_dossiers_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "activity_events_public"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_attendances: {
        Row: {
          attended_confirmed_at: string
          attended_confirmed_by: string
          booking_id: string
          contact_id: string
          environment: string
          holder_user_id: string
          incidents_reviewed: boolean
        }
        ComputedFields: never
        Insert: {
          attended_confirmed_at?: string
          attended_confirmed_by: string
          booking_id: string
          contact_id: string
          environment: string
          holder_user_id: string
          incidents_reviewed: boolean
        }
        Update: {
          attended_confirmed_at?: string
          attended_confirmed_by?: string
          booking_id?: string
          contact_id?: string
          environment?: string
          holder_user_id?: string
          incidents_reviewed?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_attendances_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_attendances_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_ledger: {
        Row: {
          actor_id: string
          booking_id: string | null
          contact_id: string
          environment: string
          holder_user_id: string
          id: string
          kind: string
          occurred_at: string
          points: number
          reason: string
          related_entry_id: string | null
          uniqueness_key: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          booking_id?: string | null
          contact_id: string
          environment: string
          holder_user_id: string
          id?: string
          kind: string
          occurred_at?: string
          points: number
          reason: string
          related_entry_id?: string | null
          uniqueness_key: string
        }
        Update: {
          actor_id?: string
          booking_id?: string | null
          contact_id?: string
          environment?: string
          holder_user_id?: string
          id?: string
          kind?: string
          occurred_at?: string
          points?: number
          reason?: string
          related_entry_id?: string | null
          uniqueness_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_ledger_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_ledger_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_ledger_related_entry_id_fkey"
            columns: ["related_entry_id"]
            isOneToOne: false
            referencedRelation: "loyalty_ledger"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_campaigns: {
        Row: {
          audience_at: string | null
          content: string
          created_at: string
          created_by: string | null
          id: string
          lease_expires_at: string | null
          lease_id: string | null
          piece_id: string | null
          preheader: string
          scheduled_at: string | null
          segments: string[]
          status: string
          subject: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audience_at?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          lease_expires_at?: string | null
          lease_id?: string | null
          piece_id?: string | null
          preheader?: string
          scheduled_at?: string | null
          segments?: string[]
          status?: string
          subject?: string
          title?: string
          updated_at?: string
        }
        Update: {
          audience_at?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          lease_expires_at?: string | null
          lease_id?: string | null
          piece_id?: string | null
          preheader?: string
          scheduled_at?: string | null
          segments?: string[]
          status?: string
          subject?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_campaigns_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "blog_posts_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_campaigns_piece_id_fkey"
            columns: ["piece_id"]
            isOneToOne: false
            referencedRelation: "editorial_pieces"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_deliveries: {
        Row: {
          attempts: number
          campaign_id: string
          confirmed_at: string
          email: string
          id: string
          last_error: string | null
          next_attempt_at: string
          notification_log_id: string | null
          provider_id: string | null
          sent_at: string | null
          status: string
          subscriber_id: string
          unsubscribe_token: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          campaign_id: string
          confirmed_at: string
          email: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          notification_log_id?: string | null
          provider_id?: string | null
          sent_at?: string | null
          status?: string
          subscriber_id: string
          unsubscribe_token: string
        }
        Update: {
          attempts?: number
          campaign_id?: string
          confirmed_at?: string
          email?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          notification_log_id?: string | null
          provider_id?: string | null
          sent_at?: string | null
          status?: string
          subscriber_id?: string
          unsubscribe_token?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_deliveries_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "newsletter_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_deliveries_notification_log_id_fkey"
            columns: ["notification_log_id"]
            isOneToOne: false
            referencedRelation: "notification_log"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_deliveries_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "newsletter_subscribers"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_subscribers: {
        Row: {
          confirm_token: string
          confirmed_at: string | null
          consent_version: string | null
          created_at: string
          discount_code: string | null
          email: string
          email_normalized: string
          id: string
          segments: string[]
          source: string
          status: string
          unsubscribe_token: string
          unsubscribed_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          confirm_token?: string
          confirmed_at?: string | null
          consent_version?: string | null
          created_at?: string
          discount_code?: string | null
          email: string
          email_normalized: string
          id?: string
          segments?: string[]
          source?: string
          status?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Update: {
          confirm_token?: string
          confirmed_at?: string | null
          consent_version?: string | null
          created_at?: string
          discount_code?: string | null
          email?: string
          email_normalized?: string
          id?: string
          segments?: string[]
          source?: string
          status?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      notification_log: {
        Row: {
          attempts: number
          booking_id: string | null
          channel: string
          contact_id: string | null
          created_at: string
          dedupe_key: string
          error: string | null
          id: string
          kind: string
          lease_expires_at: string | null
          lease_id: string | null
          next_attempt_at: string
          payload: Json | null
          payment_request_id: string | null
          provider_id: string | null
          provider_idempotency_key: string | null
          recipient: string | null
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          booking_id?: string | null
          channel?: string
          contact_id?: string | null
          created_at?: string
          dedupe_key: string
          error?: string | null
          id?: string
          kind: string
          lease_expires_at?: string | null
          lease_id?: string | null
          next_attempt_at?: string
          payload?: Json | null
          payment_request_id?: string | null
          provider_id?: string | null
          provider_idempotency_key?: string | null
          recipient?: string | null
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          booking_id?: string | null
          channel?: string
          contact_id?: string | null
          created_at?: string
          dedupe_key?: string
          error?: string | null
          id?: string
          kind?: string
          lease_expires_at?: string | null
          lease_id?: string | null
          next_attempt_at?: string
          payload?: Json | null
          payment_request_id?: string | null
          provider_id?: string | null
          provider_idempotency_key?: string | null
          recipient?: string | null
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_log_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_log_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_log_payment_request_id_fkey"
            columns: ["payment_request_id"]
            isOneToOne: false
            referencedRelation: "payment_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_requests: {
        Row: {
          amount_cents: number
          booking_id: string | null
          checkout_created_at: string | null
          checkout_expires_at: string | null
          checkout_expires_generation: number | null
          checkout_generation: number
          checkout_session_expired_at: string | null
          collection_final: boolean
          concept: string
          contact_id: string | null
          created_at: string
          currency: string
          customer_email: string | null
          environment: string
          expires_at: string
          external_key: string | null
          hold_extended_at: string | null
          id: string
          kind: string
          last_error: string | null
          paid_at: string | null
          payment_channel: string
          payment_reference: string | null
          purpose: string
          receipt_origin: string | null
          received_by: string | null
          retired_at: string | null
          retired_by: string | null
          retirement_reason: string | null
          review_required: boolean
          status: string
          stripe_payment_intent_id: string | null
          stripe_session_id: string | null
          token: string
          total_cents: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          booking_id?: string | null
          checkout_created_at?: string | null
          checkout_expires_at?: string | null
          checkout_expires_generation?: number | null
          checkout_generation?: number
          checkout_session_expired_at?: string | null
          collection_final?: boolean
          concept: string
          contact_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          environment?: string
          expires_at?: string
          external_key?: string | null
          hold_extended_at?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          paid_at?: string | null
          payment_channel?: string
          payment_reference?: string | null
          purpose?: string
          receipt_origin?: string | null
          received_by?: string | null
          retired_at?: string | null
          retired_by?: string | null
          retirement_reason?: string | null
          review_required?: boolean
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          token?: string
          total_cents?: number | null
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          booking_id?: string | null
          checkout_created_at?: string | null
          checkout_expires_at?: string | null
          checkout_expires_generation?: number | null
          checkout_generation?: number
          checkout_session_expired_at?: string | null
          collection_final?: boolean
          concept?: string
          contact_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          environment?: string
          expires_at?: string
          external_key?: string | null
          hold_extended_at?: string | null
          id?: string
          kind?: string
          last_error?: string | null
          paid_at?: string | null
          payment_channel?: string
          payment_reference?: string | null
          purpose?: string
          receipt_origin?: string | null
          received_by?: string | null
          retired_at?: string | null
          retired_by?: string | null
          retirement_reason?: string | null
          review_required?: boolean
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          token?: string
          total_cents?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_requests_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_requests_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contact_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_orders: {
        Row: {
          admin_notes: string | null
          amount_cents: number | null
          cancel_at_period_end: boolean
          created_at: string
          currency: string
          current_period_end: string | null
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          environment: string
          id: string
          last_invoice_amount_cents: number | null
          last_invoice_at: string | null
          last_invoice_status: string | null
          mode: string
          portal_token: string
          price_id: string
          product_name: string
          status: string
          stripe_customer_id: string | null
          stripe_session_id: string
          stripe_subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount_cents?: number | null
          cancel_at_period_end?: boolean
          created_at?: string
          currency?: string
          current_period_end?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          environment?: string
          id?: string
          last_invoice_amount_cents?: number | null
          last_invoice_at?: string | null
          last_invoice_status?: string | null
          mode: string
          portal_token?: string
          price_id: string
          product_name: string
          status?: string
          stripe_customer_id?: string | null
          stripe_session_id: string
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          amount_cents?: number | null
          cancel_at_period_end?: boolean
          created_at?: string
          currency?: string
          current_period_end?: string | null
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          environment?: string
          id?: string
          last_invoice_amount_cents?: number | null
          last_invoice_at?: string | null
          last_invoice_status?: string | null
          mode?: string
          portal_token?: string
          price_id?: string
          product_name?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_session_id?: string
          stripe_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      activity_events_public: {
        Row: {
          capacity_total: number | null
          catalog_snapshot: Json | null
          category: string | null
          ends_at: string | null
          event_type: string | null
          id: string | null
          latitude: number | null
          longitude: number | null
          meeting_point_public: string | null
          price_cents: number | null
          rules: string | null
          seats_reserved: number | null
          slug: string | null
          starts_at: string | null
          status: string | null
          steps: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          capacity_total?: number | null
          catalog_snapshot?: Json | null
          category?: string | null
          ends_at?: string | null
          event_type?: string | null
          id?: string | null
          latitude?: number | null
          longitude?: number | null
          meeting_point_public?: string | null
          price_cents?: number | null
          rules?: string | null
          seats_reserved?: number | null
          slug?: string | null
          starts_at?: string | null
          status?: string | null
          steps?: string | null
          title?: string | null
        }
        Update: {
          capacity_total?: number | null
          catalog_snapshot?: Json | null
          category?: string | null
          ends_at?: string | null
          event_type?: string | null
          id?: string | null
          latitude?: number | null
          longitude?: number | null
          meeting_point_public?: string | null
          price_cents?: number | null
          rules?: string | null
          seats_reserved?: number | null
          slug?: string | null
          starts_at?: string | null
          status?: string | null
          steps?: string | null
          title?: string | null
        }
        Relationships: []
      }
      blog_posts_public: {
        Row: {
          author_bio: string | null
          author_name: string | null
          category: string | null
          content: string | null
          excerpt: string | null
          featured_image: string | null
          id: string | null
          meta_description: string | null
          meta_title: string | null
          published_at: string | null
          slug: string | null
          tags: string[] | null
          title: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      accept_activity_sheet: {
        Args: {
          _email: string
          _name: string
          _phone: string
          _rgpd: boolean
          _token: string
        }
        Returns: Json
      }
      add_dossier_participant: {
        Args: { _participant: Json; _rgpd: boolean; _token: string }
        Returns: Json
      }
      add_event_dossier_participant: {
        Args: { _participant: Json; _rgpd: boolean; _token: string }
        Returns: Json
      }
      admin_adjust_loyalty: {
        Args: {
          _contact_id: string
          _environment: string
          _operation_key: string
          _points: number
          _reason: string
        }
        Returns: Json
      }
      admin_confirm_loyalty_attendance: {
        Args: {
          _attended: boolean
          _booking_id: string
          _environment: string
          _incidents_reviewed: boolean
        }
        Returns: Json
      }
      admin_customer_link_pending_count: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      admin_decide_customer_link: {
        Args: { _approve: boolean; _contact_id: string; _request_id: string }
        Returns: Json
      }
      admin_delete_activity_event: { Args: { _id: string }; Returns: Json }
      admin_delete_activity_sheet: { Args: { _id: string }; Returns: Json }
      admin_delete_booking: { Args: { _id: string }; Returns: Json }
      admin_delete_contact: { Args: { _id: string }; Returns: Json }
      admin_get_contact_customer_account: {
        Args: { _contact_id: string }
        Returns: Json
      }
      admin_get_contact_loyalty: {
        Args: { _contact_id: string; _environment: string }
        Returns: Json
      }
      admin_link_booking_contact: {
        Args: { _booking: string; _contact: string }
        Returns: Json
      }
      admin_reconcile_loyalty_credit: {
        Args: { _booking_id: string; _environment: string }
        Returns: Json
      }
      admin_redeem_loyalty: {
        Args: {
          _benefit_granted: boolean
          _booking_id: string
          _contact_id: string
          _environment: string
          _margin_no_stack_confirmed: boolean
          _reason: string
        }
        Returns: Json
      }
      admin_reset_all: { Args: { _confirm: string }; Returns: Json }
      admin_resolve_customer_payment_request: {
        Args: { _request_id: string }
        Returns: Json
      }
      admin_reverse_loyalty_credit: {
        Args: {
          _credit_entry_id: string
          _reason: string
          _reason_code: string
          _total_refund_confirmed: boolean
        }
        Returns: Json
      }
      admin_revoke_customer_link: { Args: { _link_id: string }; Returns: Json }
      admin_sync_bookings_to_contacts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      advance_contact: {
        Args: {
          _action?: string
          _booking?: string
          _contact: string
          _event?: string
          _stage: string
        }
        Returns: undefined
      }
      begin_checkout_generation: {
        Args: { _expired_session_id: string; _token: string }
        Returns: Json
      }
      booking_payment_summary: {
        Args: { _booking_id: string; _environment: string }
        Returns: Json
      }
      claim_newsletter_campaign: { Args: { _id: string }; Returns: Json }
      claim_notification: {
        Args: { _id: string; _lease_seconds?: number }
        Returns: Json
      }
      confirm_event_seats: { Args: { _booking_id: string }; Returns: Json }
      confirm_payment_request: {
        Args: {
          _amount_cents: number
          _currency: string
          _customer_email?: string
          _environment: string
          _livemode: boolean
          _notifications?: Json
          _payment_intent_id: string
          _payment_status: string
          _session_id: string
          _token: string
        }
        Returns: Json
      }
      create_deposit_intent: {
        Args: { _id: string; _payload: Json }
        Returns: Json
      }
      create_or_reuse_payment_request: {
        Args: {
          _amount_cents: number
          _booking_id: string
          _concept: string
          _customer_email: string
          _environment: string
          _purpose?: string
        }
        Returns: Json
      }
      customer_booking_payment_block: {
        Args: { _booking_id: string; _environment: string }
        Returns: string
      }
      customer_can_access_booking: {
        Args: { _booking_id: string }
        Returns: boolean
      }
      customer_can_access_payment: {
        Args: { _payment_request_id: string }
        Returns: boolean
      }
      customer_email_verified: { Args: { _user_id: string }; Returns: boolean }
      final_collection_reason: {
        Args: { _booking_id: string; _environment: string }
        Returns: string
      }
      finish_newsletter_campaign: {
        Args: { _id: string; _lease: string }
        Returns: undefined
      }
      finish_notification: {
        Args: {
          _error?: string
          _id: string
          _lease_id: string
          _provider_id?: string
          _retry_in_seconds?: number
          _status: string
        }
        Returns: Json
      }
      gen_sheet_short_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_activity_dossier: { Args: { _token: string }; Returns: Json }
      get_activity_sheet: { Args: { _token: string }; Returns: Json }
      get_catalog_for_outing: {
        Args: { p_category: string; p_slug: string }
        Returns: Json
      }
      get_event_dossier: { Args: { _token: string }; Returns: Json }
      get_my_customer_account: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_customer_bookings: {
        Args: { _environment: string }
        Returns: Json
      }
      get_my_loyalty: { Args: { _environment: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      loyalty_available_balance:
        | { Args: { _holder_user_id: string }; Returns: number }
        | {
            Args: { _environment: string; _holder_user_id: string }
            Returns: number
          }
      loyalty_booking_facts: {
        Args: { _booking_id: string; _environment: string }
        Returns: Json
      }
      loyalty_credit_attended: {
        Args: { _admin_id: string; _booking_id: string; _environment: string }
        Returns: Json
      }
      loyalty_credit_invalid: { Args: { _entry_id: string }; Returns: boolean }
      manage_newsletter_campaign: {
        Args: {
          _action: string
          _actor: string
          _expected?: string
          _id: string
          _payload: Json
        }
        Returns: string
      }
      payment_request_block_reason: {
        Args: { _payment_request_id: string }
        Returns: string
      }
      prepare_deposit_checkout: {
        Args: {
          _generation: number
          _session_seconds?: number
          _token: string
          _webhook_margin_seconds?: number
        }
        Returns: Json
      }
      prepare_final_collection: {
        Args: {
          _admin_user_id: string
          _booking_id: string
          _environment: string
        }
        Returns: Json
      }
      prepare_manual_checkout: {
        Args: { _generation: number; _token: string }
        Returns: Json
      }
      record_checkout_session: {
        Args: { _generation: number; _session_id: string; _token: string }
        Returns: Json
      }
      record_external_collection: {
        Args: {
          _admin_user_id: string
          _amount_cents: number
          _booking_id: string
          _channel: string
          _environment: string
          _key: string
          _received_at: string
          _reference: string
        }
        Returns: Json
      }
      release_event_seats: {
        Args: { _booking_id: string; _reason?: string }
        Returns: Json
      }
      release_expired_event_holds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      request_customer_contact_link: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      request_customer_payment_link: {
        Args: { _booking_id: string; _environment: string }
        Returns: Json
      }
      reserve_event_seats: {
        Args: {
          _booking_id: string
          _event_id: string
          _hold_minutes?: number
          _participants: number
        }
        Returns: Json
      }
      resolve_activity_sheet_code: { Args: { _code: string }; Returns: string }
      retire_payment_request: {
        Args: {
          _admin_user_id: string
          _payment_request_id: string
          _reason: string
          _session_clear: boolean
        }
        Returns: Json
      }
      retire_verified_collection: {
        Args: {
          _admin_user_id: string
          _expected_checkout_created_at: string
          _expected_session_id: string
          _payment_request_id: string
          _reason: string
          _session_clear: boolean
        }
        Returns: Json
      }
      save_editorial_piece: {
        Args: { _expected_updated_at?: string; _piece: Json; _status: string }
        Returns: string
      }
      stage_rank: { Args: { _s: string }; Returns: number }
      submit_activity_dossier: {
        Args: { _participants: Json; _rgpd: boolean; _token: string }
        Returns: Json
      }
      sync_booking_contact: {
        Args: {
          _b: Omit<
            Database["public"]["Tables"]["bookings"]["Row"],
            Database["public"]["Tables"]["bookings"]["ComputedFields"]
          >
        }
        Returns: string
      }
      update_my_customer_profile: {
        Args: { _full_name: string; _interests: string[]; _phone: string }
        Returns: Json
      }
      validate_payment_request: { Args: { _token: string }; Returns: Json }
    }
    Enums: {
      app_role: "admin" | "user"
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
      app_role: ["admin", "user"],
    },
  },
} as const
