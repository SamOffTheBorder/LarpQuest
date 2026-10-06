export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      api_keys: {
        Row: {
          created_at: string
          encrypted_key: string
          id: string
          label: string | null
          owner_id: string
          provider: string
          scope: string
          story_id: string | null
        }
        Insert: {
          created_at?: string
          encrypted_key: string
          id?: string
          label?: string | null
          owner_id: string
          provider?: string
          scope: string
          story_id?: string | null
        }
        Update: {
          created_at?: string
          encrypted_key?: string
          id?: string
          label?: string | null
          owner_id?: string
          provider?: string
          scope?: string
          story_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "api_keys_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      arc_summaries: {
        Row: {
          created_at: string
          embedding: string | null
          from_chapter: number
          id: string
          story_id: string
          summary: string
          to_chapter: number
        }
        Insert: {
          created_at?: string
          embedding?: string | null
          from_chapter: number
          id?: string
          story_id: string
          summary: string
          to_chapter: number
        }
        Update: {
          created_at?: string
          embedding?: string | null
          from_chapter?: number
          id?: string
          story_id?: string
          summary?: string
          to_chapter?: number
        }
        Relationships: [
          {
            foreignKeyName: "arc_summaries_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      canon_exceptions: {
        Row: {
          capability_id: string | null
          created_at: string
          created_by: string | null
          entity_id: string | null
          exception_note: string
          id: string
          rule_id: string
          story_id: string
          submission_id: string | null
        }
        Insert: {
          capability_id?: string | null
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          exception_note: string
          id?: string
          rule_id: string
          story_id: string
          submission_id?: string | null
        }
        Update: {
          capability_id?: string | null
          created_at?: string
          created_by?: string | null
          entity_id?: string | null
          exception_note?: string
          id?: string
          rule_id?: string
          story_id?: string
          submission_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "canon_exceptions_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canon_exceptions_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "canon_exceptions_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      chapter_images: {
        Row: {
          chapter_id: string
          created_at: string
          error: string | null
          id: string
          prompt: string | null
          status: string
          storage_path: string | null
          story_id: string
          updated_at: string
        }
        Insert: {
          chapter_id: string
          created_at?: string
          error?: string | null
          id?: string
          prompt?: string | null
          status?: string
          storage_path?: string | null
          story_id: string
          updated_at?: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          error?: string | null
          id?: string
          prompt?: string | null
          status?: string
          storage_path?: string | null
          story_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_images_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chapter_images_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      chapter_videos: {
        Row: {
          chapter_id: string
          created_at: string
          error: string | null
          id: string
          job_id: string | null
          status: string
          storage_path: string | null
          story_id: string
          updated_at: string
        }
        Insert: {
          chapter_id: string
          created_at?: string
          error?: string | null
          id?: string
          job_id?: string | null
          status?: string
          storage_path?: string | null
          story_id: string
          updated_at?: string
        }
        Update: {
          chapter_id?: string
          created_at?: string
          error?: string | null
          id?: string
          job_id?: string | null
          status?: string
          storage_path?: string | null
          story_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chapter_videos_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chapter_videos_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      chapters: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          continues_chapter_id: string | null
          created_at: string
          embedding: string | null
          entity_ids: string[]
          extracted_diffs: Json | null
          extraction_status: string
          generation_duration_ms: number | null
          hidden_at: string | null
          hidden_by: string | null
          id: string
          image_prompts: Json | null
          memory_status: string
          prose: string
          published_at: string
          rolled_back_at: string | null
          search_vector: unknown
          story_id: string
          summary: string | null
          turn_id: string | null
          turn_mode: string
          turn_number: number
          validation_report: Json | null
        }
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          continues_chapter_id?: string | null
          created_at?: string
          embedding?: string | null
          entity_ids?: string[]
          extracted_diffs?: Json | null
          extraction_status?: string
          generation_duration_ms?: number | null
          hidden_at?: string | null
          hidden_by?: string | null
          id?: string
          image_prompts?: Json | null
          memory_status?: string
          prose: string
          published_at?: string
          rolled_back_at?: string | null
          search_vector?: unknown
          story_id: string
          summary?: string | null
          turn_id?: string | null
          turn_mode: string
          turn_number: number
          validation_report?: Json | null
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          continues_chapter_id?: string | null
          created_at?: string
          embedding?: string | null
          entity_ids?: string[]
          extracted_diffs?: Json | null
          extraction_status?: string
          generation_duration_ms?: number | null
          hidden_at?: string | null
          hidden_by?: string | null
          id?: string
          image_prompts?: Json | null
          memory_status?: string
          prose?: string
          published_at?: string
          rolled_back_at?: string | null
          search_vector?: unknown
          story_id?: string
          summary?: string | null
          turn_id?: string | null
          turn_mode?: string
          turn_number?: number
          validation_report?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "chapters_continues_chapter_id_fkey"
            columns: ["continues_chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chapters_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chapters_turn_id_fkey"
            columns: ["turn_id"]
            isOneToOne: false
            referencedRelation: "turns"
            referencedColumns: ["id"]
          },
        ]
      }
      entities: {
        Row: {
          controlled_by: string | null
          created_at: string
          data: Json
          id: string
          name: string
          search_vector: unknown
          status: string
          story_id: string
          type: string
          updated_at: string
        }
        Insert: {
          controlled_by?: string | null
          created_at?: string
          data?: Json
          id?: string
          name: string
          search_vector?: unknown
          status?: string
          story_id: string
          type: string
          updated_at?: string
        }
        Update: {
          controlled_by?: string | null
          created_at?: string
          data?: Json
          id?: string
          name?: string
          search_vector?: unknown
          status?: string
          story_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "entities_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_history: {
        Row: {
          applied_by: string | null
          chapter_id: string | null
          created_at: string
          diff: Json
          entity_id: string
          id: string
          is_reversal: boolean
          story_id: string
        }
        Insert: {
          applied_by?: string | null
          chapter_id?: string | null
          created_at?: string
          diff: Json
          entity_id: string
          id?: string
          is_reversal?: boolean
          story_id: string
        }
        Update: {
          applied_by?: string | null
          chapter_id?: string | null
          created_at?: string
          diff?: Json
          entity_id?: string
          id?: string
          is_reversal?: boolean
          story_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "entity_history_chapter_fk"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_history_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_history_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      entity_reference_images: {
        Row: {
          created_at: string
          entity_id: string
          id: string
          storage_path: string
          story_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          entity_id: string
          id?: string
          storage_path: string
          story_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: string
          id?: string
          storage_path?: string
          story_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "entity_reference_images_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "entity_reference_images_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      export_jobs: {
        Row: {
          created_at: string
          error: string | null
          format: string
          id: string
          requested_by: string | null
          status: string
          storage_path: string | null
          story_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          error?: string | null
          format: string
          id?: string
          requested_by?: string | null
          status?: string
          storage_path?: string | null
          story_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          error?: string | null
          format?: string
          id?: string
          requested_by?: string | null
          status?: string
          storage_path?: string | null
          story_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "export_jobs_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      extraction_queue: {
        Row: {
          attempt_count: number
          chapter_id: string
          claimed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          status: string
          story_id: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          chapter_id: string
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          status?: string
          story_id: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          chapter_id?: string
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          status?: string
          story_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "extraction_queue_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: true
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extraction_queue_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      image_prompt_queue: {
        Row: {
          attempt_count: number
          chapter_id: string
          claimed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          status: string
          story_id: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          chapter_id: string
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          status?: string
          story_id: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          chapter_id?: string
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          status?: string
          story_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "image_prompt_queue_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: true
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "image_prompt_queue_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_acceptances: {
        Row: {
          accepted_at: string
          document: string
          email: string
          id: string
          version: string
        }
        Insert: {
          accepted_at?: string
          document: string
          email: string
          id?: string
          version: string
        }
        Update: {
          accepted_at?: string
          document?: string
          email?: string
          id?: string
          version?: string
        }
        Relationships: []
      }
      memory_queue: {
        Row: {
          attempt_count: number
          chapter_id: string
          claimed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          status: string
          story_id: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          chapter_id: string
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          status?: string
          story_id: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          chapter_id?: string
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          status?: string
          story_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "memory_queue_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: true
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memory_queue_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          updated_at: string
          username: string
        }
        Insert: {
          created_at?: string
          id: string
          updated_at?: string
          username: string
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
          username?: string
        }
        Relationships: []
      }
      proposals: {
        Row: {
          created_at: string
          entity_id: string | null
          gm_override: boolean
          id: string
          imposed_limits: Json | null
          narrative_cost: string | null
          proposal: string
          reasoning: string | null
          story_id: string
          suggested_alternative: string | null
          verdict: string | null
        }
        Insert: {
          created_at?: string
          entity_id?: string | null
          gm_override?: boolean
          id?: string
          imposed_limits?: Json | null
          narrative_cost?: string | null
          proposal: string
          reasoning?: string | null
          story_id: string
          suggested_alternative?: string | null
          verdict?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: string | null
          gm_override?: boolean
          id?: string
          imposed_limits?: Json | null
          narrative_cost?: string | null
          proposal?: string
          reasoning?: string | null
          story_id?: string
          suggested_alternative?: string | null
          verdict?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "proposals_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposals_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limit_counters: {
        Row: {
          action: string
          count: number
          key: string
          window_start: string
        }
        Insert: {
          action: string
          count?: number
          key: string
          window_start: string
        }
        Update: {
          action?: string
          count?: number
          key?: string
          window_start?: string
        }
        Relationships: []
      }
      research_jobs: {
        Row: {
          attempt_count: number
          created_at: string
          draft_id: string
          id: string
          last_error: string | null
          output: Json | null
          previous_output: Json | null
          stage: string
          status: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          created_at?: string
          draft_id: string
          id?: string
          last_error?: string | null
          output?: Json | null
          previous_output?: Json | null
          stage: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          draft_id?: string
          id?: string
          last_error?: string | null
          output?: Json | null
          previous_output?: Json | null
          stage?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "research_jobs_draft_id_fkey"
            columns: ["draft_id"]
            isOneToOne: false
            referencedRelation: "universe_drafts"
            referencedColumns: ["id"]
          },
        ]
      }
      share_links: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          revoked_at: string | null
          story_id: string
          token: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          revoked_at?: string | null
          story_id: string
          token: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          revoked_at?: string | null
          story_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "share_links_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      stories: {
        Row: {
          conflict_policy: string
          content_rating: string
          created_at: string
          current_turn: number
          id: string
          model_config: Json
          owner_id: string | null
          spend_cap_usd: number | null
          status: string
          title: string
          turn_config: Json
          universe_id: string | null
          universe_version: number | null
          updated_at: string
          world_ledger: Json
        }
        Insert: {
          conflict_policy?: string
          content_rating: string
          created_at?: string
          current_turn?: number
          id?: string
          model_config?: Json
          owner_id?: string | null
          spend_cap_usd?: number | null
          status?: string
          title: string
          turn_config?: Json
          universe_id?: string | null
          universe_version?: number | null
          updated_at?: string
          world_ledger?: Json
        }
        Update: {
          conflict_policy?: string
          content_rating?: string
          created_at?: string
          current_turn?: number
          id?: string
          model_config?: Json
          owner_id?: string | null
          spend_cap_usd?: number | null
          status?: string
          title?: string
          turn_config?: Json
          universe_id?: string | null
          universe_version?: number | null
          updated_at?: string
          world_ledger?: Json
        }
        Relationships: [
          {
            foreignKeyName: "stories_universe_id_fkey"
            columns: ["universe_id"]
            isOneToOne: false
            referencedRelation: "universes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stories_universe_version_fk"
            columns: ["universe_id", "universe_version"]
            isOneToOne: false
            referencedRelation: "universe_versions"
            referencedColumns: ["universe_id", "version"]
          },
        ]
      }
      story_import_assets: {
        Row: {
          byte_size: number
          content_type: string
          created_at: string
          entity_id: string | null
          id: string
          source_path: string
          storage_path: string
          story_id: string
          updated_at: string
        }
        Insert: {
          byte_size: number
          content_type: string
          created_at?: string
          entity_id?: string | null
          id?: string
          source_path: string
          storage_path: string
          story_id: string
          updated_at?: string
        }
        Update: {
          byte_size?: number
          content_type?: string
          created_at?: string
          entity_id?: string | null
          id?: string
          source_path?: string
          storage_path?: string
          story_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_import_assets_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_import_assets_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      story_import_sources: {
        Row: {
          content: string
          created_at: string
          id: string
          source_path: string
          story_id: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          source_path: string
          story_id: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          source_path?: string
          story_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_import_sources_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      story_invites: {
        Row: {
          created_at: string
          created_by: string | null
          expires_at: string
          id: string
          max_uses: number | null
          revoked_at: string | null
          role: string
          story_id: string
          token: string
          use_count: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          expires_at: string
          id?: string
          max_uses?: number | null
          revoked_at?: string | null
          role: string
          story_id: string
          token: string
          use_count?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          expires_at?: string
          id?: string
          max_uses?: number | null
          revoked_at?: string | null
          role?: string
          story_id?: string
          token?: string
          use_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "story_invites_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      story_members: {
        Row: {
          joined_at: string
          joined_via_invite: string | null
          role: string
          story_id: string
          user_id: string
        }
        Insert: {
          joined_at?: string
          joined_via_invite?: string | null
          role: string
          story_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          joined_via_invite?: string | null
          role?: string
          story_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_members_joined_via_invite_fkey"
            columns: ["joined_via_invite"]
            isOneToOne: false
            referencedRelation: "story_invites"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_members_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      story_premise_drafts: {
        Row: {
          created_at: string
          id: string
          input: Json
          notes: string | null
          owner_id: string | null
          premise: Json
          status: string
          story_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          input: Json
          notes?: string | null
          owner_id?: string | null
          premise?: Json
          status?: string
          story_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          input?: Json
          notes?: string | null
          owner_id?: string | null
          premise?: Json
          status?: string
          story_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_premise_drafts_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      story_reports: {
        Row: {
          chapter_id: string | null
          created_at: string
          id: string
          reason: string
          reporter_id: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
          story_id: string
          submission_id: string | null
        }
        Insert: {
          chapter_id?: string | null
          created_at?: string
          id?: string
          reason: string
          reporter_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          story_id: string
          submission_id?: string | null
        }
        Update: {
          chapter_id?: string | null
          created_at?: string
          id?: string
          reason?: string
          reporter_id?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
          story_id?: string
          submission_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "story_reports_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_reports_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_reports_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          content: string
          entity_id: string | null
          id: string
          proposals: Json | null
          story_id: string
          submitted_at: string
          take_as_fact: boolean
          turn_id: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          content: string
          entity_id?: string | null
          id?: string
          proposals?: Json | null
          story_id: string
          submitted_at?: string
          take_as_fact?: boolean
          turn_id: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          content?: string
          entity_id?: string | null
          id?: string
          proposals?: Json | null
          story_id?: string
          submitted_at?: string
          take_as_fact?: boolean
          turn_id?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_entity_id_fkey"
            columns: ["entity_id"]
            isOneToOne: false
            referencedRelation: "entities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_turn_id_fkey"
            columns: ["turn_id"]
            isOneToOne: false
            referencedRelation: "turns"
            referencedColumns: ["id"]
          },
        ]
      }
      turn_mode_changes: {
        Row: {
          changed_by: string | null
          created_at: string
          id: string
          new_mode: string
          previous_mode: string | null
          story_id: string
        }
        Insert: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_mode: string
          previous_mode?: string | null
          story_id: string
        }
        Update: {
          changed_by?: string | null
          created_at?: string
          id?: string
          new_mode?: string
          previous_mode?: string | null
          story_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "turn_mode_changes_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      turns: {
        Row: {
          attempt_count: number
          continues_chapter_id: string | null
          created_at: string
          deadline: string | null
          failure_reason: string | null
          id: string
          mode: string
          moderation_reason: string | null
          moderation_status: string | null
          partial_prose: string | null
          scene_setup: string | null
          status: string
          story_id: string
          turn_number: number
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          continues_chapter_id?: string | null
          created_at?: string
          deadline?: string | null
          failure_reason?: string | null
          id?: string
          mode?: string
          moderation_reason?: string | null
          moderation_status?: string | null
          partial_prose?: string | null
          scene_setup?: string | null
          status?: string
          story_id: string
          turn_number: number
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          continues_chapter_id?: string | null
          created_at?: string
          deadline?: string | null
          failure_reason?: string | null
          id?: string
          mode?: string
          moderation_reason?: string | null
          moderation_status?: string | null
          partial_prose?: string | null
          scene_setup?: string | null
          status?: string
          story_id?: string
          turn_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "turns_continues_chapter_id_fkey"
            columns: ["continues_chapter_id"]
            isOneToOne: false
            referencedRelation: "chapters"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turns_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      universe_drafts: {
        Row: {
          created_at: string
          draft: Json
          id: string
          input: Json
          owner_id: string | null
          published_version: number | null
          status: string
          universe_id: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          draft?: Json
          id?: string
          input: Json
          owner_id?: string | null
          published_version?: number | null
          status?: string
          universe_id?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          draft?: Json
          id?: string
          input?: Json
          owner_id?: string | null
          published_version?: number | null
          status?: string
          universe_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "universe_drafts_universe_id_fkey"
            columns: ["universe_id"]
            isOneToOne: false
            referencedRelation: "universes"
            referencedColumns: ["id"]
          },
        ]
      }
      universe_versions: {
        Row: {
          canon_bible_rules_only: Json | null
          canon_bible_summary: Json | null
          context_policy: Json
          created_at: string
          entity_schema: Json
          id: string
          progression_config: Json
          progression_model: string
          published_at: string
          universe_id: string
          validation_rules: Json
          version: number
        }
        Insert: {
          canon_bible_rules_only?: Json | null
          canon_bible_summary?: Json | null
          context_policy?: Json
          created_at?: string
          entity_schema: Json
          id?: string
          progression_config?: Json
          progression_model: string
          published_at?: string
          universe_id: string
          validation_rules?: Json
          version: number
        }
        Update: {
          canon_bible_rules_only?: Json | null
          canon_bible_summary?: Json | null
          context_policy?: Json
          created_at?: string
          entity_schema?: Json
          id?: string
          progression_config?: Json
          progression_model?: string
          published_at?: string
          universe_id?: string
          validation_rules?: Json
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "universe_versions_universe_id_fkey"
            columns: ["universe_id"]
            isOneToOne: false
            referencedRelation: "universes"
            referencedColumns: ["id"]
          },
        ]
      }
      universes: {
        Row: {
          created_at: string
          forked_from: string | null
          id: string
          is_public: boolean
          name: string
          owner_id: string | null
        }
        Insert: {
          created_at?: string
          forked_from?: string | null
          id?: string
          is_public?: boolean
          name: string
          owner_id?: string | null
        }
        Update: {
          created_at?: string
          forked_from?: string | null
          id?: string
          is_public?: boolean
          name?: string
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "universes_forked_from_fkey"
            columns: ["forked_from"]
            isOneToOne: false
            referencedRelation: "universes"
            referencedColumns: ["id"]
          },
        ]
      }
      usage_log: {
        Row: {
          completion_tokens: number
          cost_usd: number
          created_at: string
          id: string
          model: string
          prompt_tokens: number
          role: string
          story_id: string | null
          succeeded: boolean
          used_fallback_model: boolean
          user_id: string | null
        }
        Insert: {
          completion_tokens?: number
          cost_usd?: number
          created_at?: string
          id?: string
          model: string
          prompt_tokens?: number
          role: string
          story_id?: string | null
          succeeded?: boolean
          used_fallback_model?: boolean
          user_id?: string | null
        }
        Update: {
          completion_tokens?: number
          cost_usd?: number
          created_at?: string
          id?: string
          model?: string
          prompt_tokens?: number
          role?: string
          story_id?: string | null
          succeeded?: boolean
          used_fallback_model?: boolean
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "usage_log_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          accent_hue: number
          character_action_label: string
          created_at: string
          font_pairing: string
          mobile_mode: boolean
          spend_cap_usd: number | null
          text_scale: number
          theme_preset: string
          updated_at: string
          user_id: string
        }
        Insert: {
          accent_hue?: number
          character_action_label?: string
          created_at?: string
          font_pairing?: string
          mobile_mode?: boolean
          spend_cap_usd?: number | null
          text_scale?: number
          theme_preset?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          accent_hue?: number
          character_action_label?: string
          created_at?: string
          font_pairing?: string
          mobile_mode?: boolean
          spend_cap_usd?: number | null
          text_scale?: number
          theme_preset?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      world_advisor_requests: {
        Row: {
          after_ledger: Json | null
          answer: string
          applied_at: string | null
          applied_by: string | null
          before_ledger: Json | null
          created_at: string
          failure_message: string | null
          grounding: string
          id: string
          proposed_patch: Json
          question: string
          requester_id: string | null
          status: string
          story_id: string
        }
        Insert: {
          after_ledger?: Json | null
          answer: string
          applied_at?: string | null
          applied_by?: string | null
          before_ledger?: Json | null
          created_at?: string
          failure_message?: string | null
          grounding: string
          id?: string
          proposed_patch?: Json
          question: string
          requester_id?: string | null
          status?: string
          story_id: string
        }
        Update: {
          after_ledger?: Json | null
          answer?: string
          applied_at?: string | null
          applied_by?: string | null
          before_ledger?: Json | null
          created_at?: string
          failure_message?: string | null
          grounding?: string
          id?: string
          proposed_patch?: Json
          question?: string
          requester_id?: string | null
          status?: string
          story_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_advisor_requests_story_id_fkey"
            columns: ["story_id"]
            isOneToOne: false
            referencedRelation: "stories"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _apply_ledger_operations: {
        Args: { p_ledger: Json; p_operations: Json }
        Returns: Json
      }
      _recompute_current_turn: {
        Args: { p_include_archived: boolean; p_story_id: string }
        Returns: undefined
      }
      _reverse_chapter_diffs: {
        Args: { p_chapter_id: string; p_evidence: string; p_user_id: string }
        Returns: {
          entity_id: string
          field: string
          outcome: string
        }[]
      }
      add_manual_chapter: {
        Args: { p_prose: string; p_story_id: string; p_user_id: string }
        Returns: {
          archived_at: string | null
          archived_by: string | null
          continues_chapter_id: string | null
          created_at: string
          embedding: string | null
          entity_ids: string[]
          extracted_diffs: Json | null
          extraction_status: string
          generation_duration_ms: number | null
          hidden_at: string | null
          hidden_by: string | null
          id: string
          image_prompts: Json | null
          memory_status: string
          prose: string
          published_at: string
          rolled_back_at: string | null
          search_vector: unknown
          story_id: string
          summary: string | null
          turn_id: string | null
          turn_mode: string
          turn_number: number
          validation_report: Json | null
        }
        SetofOptions: {
          from: "*"
          to: "chapters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      apply_entity_update: {
        Args: {
          p_applied_by?: string
          p_chapter_id?: string
          p_data: Json
          p_diff: Json
          p_entity_id: string
          p_is_reversal?: boolean
        }
        Returns: {
          controlled_by: string | null
          created_at: string
          data: Json
          id: string
          name: string
          search_vector: unknown
          status: string
          story_id: string
          type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "entities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      apply_gm_canon_edit: {
        Args: {
          p_note: string
          p_operations: Json
          p_story_id: string
          p_user_id: string
        }
        Returns: {
          after_ledger: Json
          before_ledger: Json
          request_id: string
        }[]
      }
      apply_world_advisor_edit: {
        Args: { p_request_id: string; p_user_id: string }
        Returns: {
          after_ledger: Json
          applied_at: string
          before_ledger: Json
          request_id: string
          story_id: string
        }[]
      }
      archive_chapter: {
        Args: { p_chapter_id: string; p_user_id: string }
        Returns: undefined
      }
      check_rate_limit: {
        Args: {
          p_action: string
          p_key: string
          p_limit: number
          p_window_seconds: number
        }
        Returns: {
          allowed: boolean
          current_count: number
          retry_after_seconds: number
        }[]
      }
      claim_extraction_job: {
        Args: { stale_after?: string }
        Returns: {
          attempt_count: number
          chapter_id: string
          claimed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          status: string
          story_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "extraction_queue"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_image_prompt_job: {
        Args: { stale_after?: string }
        Returns: {
          attempt_count: number
          chapter_id: string
          claimed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          status: string
          story_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "image_prompt_queue"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_memory_job: {
        Args: { stale_after?: string }
        Returns: {
          attempt_count: number
          chapter_id: string
          claimed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          status: string
          story_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "memory_queue"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      clone_universe: {
        Args: { p_owner_id: string; p_universe_id: string }
        Returns: {
          canon_bible_rules_only: Json | null
          canon_bible_summary: Json | null
          context_policy: Json
          created_at: string
          entity_schema: Json
          id: string
          progression_config: Json
          progression_model: string
          published_at: string
          universe_id: string
          validation_rules: Json
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "universe_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      continue_fight_turn: {
        Args: { p_chapter_id: string; p_story_id: string }
        Returns: {
          attempt_count: number
          continues_chapter_id: string | null
          created_at: string
          deadline: string | null
          failure_reason: string | null
          id: string
          mode: string
          moderation_reason: string | null
          moderation_status: string | null
          partial_prose: string | null
          scene_setup: string | null
          status: string
          story_id: string
          turn_number: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "turns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_entity_with_history: {
        Args: {
          p_controlled_by?: string
          p_created_by: string
          p_data: Json
          p_name: string
          p_story_id: string
          p_type: string
        }
        Returns: {
          controlled_by: string | null
          created_at: string
          data: Json
          id: string
          name: string
          search_vector: unknown
          status: string
          story_id: string
          type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "entities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rename_entity_with_history: {
        Args: {
          p_applied_by?: string
          p_diff?: Json
          p_entity_id: string
          p_name: string
        }
        Returns: {
          controlled_by: string | null
          created_at: string
          data: Json
          id: string
          name: string
          search_vector: unknown
          status: string
          story_id: string
          type: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "entities"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_story: {
        Args: {
          p_content_rating: string
          p_model_config: Json
          p_owner_id: string
          p_title: string
          p_turn_config?: Json
          p_universe_id?: string
          p_universe_version?: number
        }
        Returns: {
          conflict_policy: string
          content_rating: string
          created_at: string
          current_turn: number
          id: string
          model_config: Json
          owner_id: string | null
          spend_cap_usd: number | null
          status: string
          title: string
          turn_config: Json
          universe_id: string | null
          universe_version: number | null
          updated_at: string
          world_ledger: Json
        }
        SetofOptions: {
          from: "*"
          to: "stories"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_universe_with_version: {
        Args: {
          p_canon_bible_rules_only?: Json
          p_canon_bible_summary?: Json
          p_context_policy?: Json
          p_entity_schema: Json
          p_name: string
          p_owner_id: string
          p_progression_config?: Json
          p_progression_model: string
          p_validation_rules?: Json
        }
        Returns: {
          canon_bible_rules_only: Json | null
          canon_bible_summary: Json | null
          context_policy: Json
          created_at: string
          entity_schema: Json
          id: string
          progression_config: Json
          progression_model: string
          published_at: string
          universe_id: string
          validation_rules: Json
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "universe_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_chapter: {
        Args: { p_chapter_id: string; p_user_id: string }
        Returns: {
          conflict_count: number
          reversed_count: number
        }[]
      }
      delete_failed_turn: {
        Args: { p_turn_id: string; p_user_id: string }
        Returns: undefined
      }
      delete_orphan_turn: {
        Args: { p_turn_id: string; p_user_id: string }
        Returns: undefined
      }
      edit_chapter_prose: {
        Args: { p_chapter_id: string; p_new_prose: string; p_user_id: string }
        Returns: {
          changed: boolean
          conflict_count: number
          reversed_count: number
        }[]
      }
      is_story_member: { Args: { target_story_id: string }; Returns: boolean }
      is_story_member_for_universe: {
        Args: { target_universe_id: string }
        Returns: boolean
      }
      is_story_owner: { Args: { target_story_id: string }; Returns: boolean }
      is_story_role: {
        Args: { roles: string[]; target_story_id: string }
        Returns: boolean
      }
      join_story_via_invite: {
        Args: { p_token: string }
        Returns: {
          role: string
          story_id: string
        }[]
      }
      leave_story: { Args: { p_story_id: string }; Returns: undefined }
      match_arc_summaries: {
        Args: {
          p_match_count?: number
          p_query_embedding: string
          p_story_id: string
        }
        Returns: {
          from_chapter: number
          similarity: number
          summary: string
          to_chapter: number
        }[]
      }
      match_chapter_summaries: {
        Args: {
          p_match_count?: number
          p_query_embedding: string
          p_story_id: string
        }
        Returns: {
          similarity: number
          summary: string
          turn_number: number
        }[]
      }
      open_turn: {
        Args: { p_mode?: string; p_scene_setup?: string; p_story_id: string }
        Returns: {
          attempt_count: number
          continues_chapter_id: string | null
          created_at: string
          deadline: string | null
          failure_reason: string | null
          id: string
          mode: string
          moderation_reason: string | null
          moderation_status: string | null
          partial_prose: string | null
          scene_setup: string | null
          status: string
          story_id: string
          turn_number: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "turns"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      publish_chapter: {
        Args: {
          p_entity_ids?: string[]
          p_prose: string
          p_turn_id: string
          p_validation_report?: Json
        }
        Returns: {
          archived_at: string | null
          archived_by: string | null
          continues_chapter_id: string | null
          created_at: string
          embedding: string | null
          entity_ids: string[]
          extracted_diffs: Json | null
          extraction_status: string
          generation_duration_ms: number | null
          hidden_at: string | null
          hidden_by: string | null
          id: string
          image_prompts: Json | null
          memory_status: string
          prose: string
          published_at: string
          rolled_back_at: string | null
          search_vector: unknown
          story_id: string
          summary: string | null
          turn_id: string | null
          turn_mode: string
          turn_number: number
          validation_report: Json | null
        }
        SetofOptions: {
          from: "*"
          to: "chapters"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      publish_universe_version: {
        Args: {
          p_canon_bible_rules_only?: Json
          p_canon_bible_summary?: Json
          p_context_policy?: Json
          p_entity_schema: Json
          p_owner_id: string
          p_progression_config?: Json
          p_progression_model: string
          p_universe_id: string
          p_validation_rules?: Json
        }
        Returns: {
          canon_bible_rules_only: Json | null
          canon_bible_summary: Json | null
          context_policy: Json
          created_at: string
          entity_schema: Json
          id: string
          progression_config: Json
          progression_model: string
          published_at: string
          universe_id: string
          validation_rules: Json
          version: number
        }
        SetofOptions: {
          from: "*"
          to: "universe_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      resolve_share_link: { Args: { p_token: string }; Returns: string }
      restore_chapter: {
        Args: { p_chapter_id: string; p_user_id: string }
        Returns: undefined
      }
      rollback_chapter: {
        Args: { p_chapter_id: string; p_user_id: string }
        Returns: {
          entity_history_id: string
          entity_id: string
          field: string
          outcome: string
        }[]
      }
      search_story: {
        Args: { p_query: string; p_story_id: string }
        Returns: Database["public"]["CompositeTypes"]["story_search_result"][]
        SetofOptions: {
          from: "*"
          to: "story_search_result"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      spend_to_date: {
        Args: { target_story_id: string; target_user_id: string }
        Returns: {
          story_spend_usd: number
          user_spend_usd: number
        }[]
      }
      start_research_job: {
        Args: { p_draft_id: string; p_stage: string }
        Returns: {
          attempt_count: number
          created_at: string
          draft_id: string
          id: string
          last_error: string | null
          output: Json | null
          previous_output: Json | null
          stage: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "research_jobs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      transfer_story_ownership: {
        Args: { p_new_owner_id: string; p_story_id: string }
        Returns: undefined
      }
      upgrade_story_universe_version: {
        Args: {
          p_owner_id: string
          p_story_id: string
          p_universe_version: number
        }
        Returns: {
          conflict_policy: string
          content_rating: string
          created_at: string
          current_turn: number
          id: string
          model_config: Json
          owner_id: string | null
          spend_cap_usd: number | null
          status: string
          title: string
          turn_config: Json
          universe_id: string | null
          universe_version: number | null
          updated_at: string
          world_ledger: Json
        }
        SetofOptions: {
          from: "*"
          to: "stories"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      story_search_result: {
        kind: string | null
        id: string | null
        title: string | null
        snippet: string | null
        rank: number | null
      }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
