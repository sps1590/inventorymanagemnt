
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "addons": {
                  Row: {
                    "billing_period": string,"code": string,"created_at": string,"description_bn": string | null,"description_en": string | null,"features": NonNullable<Json>,"id": string,"is_active": boolean,"name_bn": string,"name_en": string,"price_bdt": number,"requires_manual_approval": boolean,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_period"?: string,"code": string,"created_at"?: string,"description_bn"?: string | null,"description_en"?: string | null,"features"?: NonNullable<Json>,"id"?: string,"is_active"?: boolean,"name_bn": string,"name_en": string,"price_bdt"?: number,"requires_manual_approval"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "billing_period"?: string,"code"?: string,"created_at"?: string,"description_bn"?: string | null,"description_en"?: string | null,"features"?: NonNullable<Json>,"id"?: string,"is_active"?: boolean,"name_bn"?: string,"name_en"?: string,"price_bdt"?: number,"requires_manual_approval"?: boolean,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"alerts": {
                  Row: {
                    "alert_type": Database["public"]['Enums']["alert_type"],"batch_id": string | null,"created_at": string,"customer_id": string | null,"dedupe_key": string,"id": string,"is_read": boolean,"message": string | null,"meta": NonNullable<Json>,"product_id": string | null,"resolved_at": string | null,"severity": Database["public"]['Enums']["alert_severity"],"tenant_id": string,"title": string,"updated_at": string,"vendor_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_type": Database["public"]['Enums']["alert_type"],"batch_id"?: string | null,"created_at"?: string,"customer_id"?: string | null,"dedupe_key": string,"id"?: string,"is_read"?: boolean,"message"?: string | null,"meta"?: NonNullable<Json>,"product_id"?: string | null,"resolved_at"?: string | null,"severity"?: Database["public"]['Enums']["alert_severity"],"tenant_id": string,"title": string,"updated_at"?: string,"vendor_id"?: string | null
                  }
                  Update: {
                    "alert_type"?: Database["public"]['Enums']["alert_type"],"batch_id"?: string | null,"created_at"?: string,"customer_id"?: string | null,"dedupe_key"?: string,"id"?: string,"is_read"?: boolean,"message"?: string | null,"meta"?: NonNullable<Json>,"product_id"?: string | null,"resolved_at"?: string | null,"severity"?: Database["public"]['Enums']["alert_severity"],"tenant_id"?: string,"title"?: string,"updated_at"?: string,"vendor_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "alerts_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "stock_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_expiry_watch"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "alerts_customer_fk"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_customer_fk"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_baki_aging"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "alerts_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "alerts_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "alerts_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "alerts_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "alerts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_vendor_fk"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_email": string | null,"actor_id": string | null,"created_at": string,"entity": string | null,"entity_id": string | null,"id": number,"ip": string | null,"meta": NonNullable<Json>,"tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_email"?: string | null,"actor_id"?: string | null,"created_at"?: string,"entity"?: string | null,"entity_id"?: string | null,"id"?: number,"ip"?: string | null,"meta"?: NonNullable<Json>,"tenant_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_email"?: string | null,"actor_id"?: string | null,"created_at"?: string,"entity"?: string | null,"entity_id"?: string | null,"id"?: number,"ip"?: string | null,"meta"?: NonNullable<Json>,"tenant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"baki_reminders": {
                  Row: {
                    "amount_due": number,"blocked_reason": string | null,"channel": Database["public"]['Enums']["notify_channel"],"created_at": string,"created_by": string | null,"customer_id": string,"error": string | null,"id": string,"locale": string,"provider": string | null,"provider_ref": string | null,"recipient": string | null,"rendered_body": string | null,"sale_id": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["notify_status"],"subject": string | null,"template_key": string,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_due"?: number,"blocked_reason"?: string | null,"channel": Database["public"]['Enums']["notify_channel"],"created_at"?: string,"created_by"?: string | null,"customer_id": string,"error"?: string | null,"id"?: string,"locale"?: string,"provider"?: string | null,"provider_ref"?: string | null,"recipient"?: string | null,"rendered_body"?: string | null,"sale_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notify_status"],"subject"?: string | null,"template_key"?: string,"tenant_id": string
                  }
                  Update: {
                    "amount_due"?: number,"blocked_reason"?: string | null,"channel"?: Database["public"]['Enums']["notify_channel"],"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"error"?: string | null,"id"?: string,"locale"?: string,"provider"?: string | null,"provider_ref"?: string | null,"recipient"?: string | null,"rendered_body"?: string | null,"sale_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notify_status"],"subject"?: string | null,"template_key"?: string,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "baki_reminders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "baki_reminders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_baki_aging"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "baki_reminders_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "baki_reminders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"baki_transactions": {
                  Row: {
                    "amount": number,"balance_after": number,"created_at": string,"created_by": string | null,"customer_id": string,"id": string,"note": string | null,"occurred_at": string,"payment_method": Database["public"]['Enums']["payment_method"] | null,"reference": string | null,"sale_id": string | null,"tenant_id": string,"txn_type": Database["public"]['Enums']["baki_txn_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"balance_after"?: number,"created_at"?: string,"created_by"?: string | null,"customer_id": string,"id"?: string,"note"?: string | null,"occurred_at"?: string,"payment_method"?: Database["public"]['Enums']["payment_method"] | null,"reference"?: string | null,"sale_id"?: string | null,"tenant_id": string,"txn_type": Database["public"]['Enums']["baki_txn_type"]
                  }
                  Update: {
                    "amount"?: number,"balance_after"?: number,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string,"id"?: string,"note"?: string | null,"occurred_at"?: string,"payment_method"?: Database["public"]['Enums']["payment_method"] | null,"reference"?: string | null,"sale_id"?: string | null,"tenant_id"?: string,"txn_type"?: Database["public"]['Enums']["baki_txn_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "baki_transactions_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "baki_transactions_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_baki_aging"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "baki_transactions_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "baki_transactions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"name_bn": string | null,"parent_id": string | null,"sort_order": number,"tenant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"name_bn"?: string | null,"parent_id"?: string | null,"sort_order"?: number,"tenant_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"name_bn"?: string | null,"parent_id"?: string | null,"sort_order"?: number,"tenant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "categories_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"customers": {
                  Row: {
                    "address": string | null,"allow_credit": boolean,"baki_balance": number,"created_at": string,"created_by": string | null,"credit_limit": number,"email": string | null,"id": string,"is_active": boolean,"last_payment_at": string | null,"last_sale_at": string | null,"name": string,"name_bn": string | null,"notes": string | null,"opening_balance": number,"phone": string | null,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"allow_credit"?: boolean,"baki_balance"?: number,"created_at"?: string,"created_by"?: string | null,"credit_limit"?: number,"email"?: string | null,"id"?: string,"is_active"?: boolean,"last_payment_at"?: string | null,"last_sale_at"?: string | null,"name": string,"name_bn"?: string | null,"notes"?: string | null,"opening_balance"?: number,"phone"?: string | null,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"allow_credit"?: boolean,"baki_balance"?: number,"created_at"?: string,"created_by"?: string | null,"credit_limit"?: number,"email"?: string | null,"id"?: string,"is_active"?: boolean,"last_payment_at"?: string | null,"last_sale_at"?: string | null,"name"?: string,"name_bn"?: string | null,"notes"?: string | null,"opening_balance"?: number,"phone"?: string | null,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customers_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"demo_accounts": {
                  Row: {
                    "business_type": Database["public"]['Enums']["business_type"] | null,"created_at": string,"email": string,"id": string,"is_active": boolean,"label_bn": string,"label_en": string,"note": string | null,"password_plain": string,"role": Database["public"]['Enums']["user_role"],"tenant_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_type"?: Database["public"]['Enums']["business_type"] | null,"created_at"?: string,"email": string,"id"?: string,"is_active"?: boolean,"label_bn": string,"label_en": string,"note"?: string | null,"password_plain": string,"role"?: Database["public"]['Enums']["user_role"],"tenant_id"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "business_type"?: Database["public"]['Enums']["business_type"] | null,"created_at"?: string,"email"?: string,"id"?: string,"is_active"?: boolean,"label_bn"?: string,"label_en"?: string,"note"?: string | null,"password_plain"?: string,"role"?: Database["public"]['Enums']["user_role"],"tenant_id"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "demo_accounts_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"locations": {
                  Row: {
                    "code": string | null,"created_at": string,"full_path": string | null,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["location_kind"],"name": string,"name_bn": string | null,"parent_id": string | null,"sort_order": number,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string | null,"created_at"?: string,"full_path"?: string | null,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["location_kind"],"name": string,"name_bn"?: string | null,"parent_id"?: string | null,"sort_order"?: number,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string | null,"created_at"?: string,"full_path"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["location_kind"],"name"?: string,"name_bn"?: string | null,"parent_id"?: string | null,"sort_order"?: number,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "locations_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "locations_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_templates": {
                  Row: {
                    "body_bn": string,"body_en": string,"channel": Database["public"]['Enums']["notify_channel"],"created_at": string,"id": string,"is_active": boolean,"key": string,"subject_bn": string | null,"subject_en": string | null,"tenant_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body_bn": string,"body_en": string,"channel": Database["public"]['Enums']["notify_channel"],"created_at"?: string,"id"?: string,"is_active"?: boolean,"key": string,"subject_bn"?: string | null,"subject_en"?: string | null,"tenant_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "body_bn"?: string,"body_en"?: string,"channel"?: Database["public"]['Enums']["notify_channel"],"created_at"?: string,"id"?: string,"is_active"?: boolean,"key"?: string,"subject_bn"?: string | null,"subject_en"?: string | null,"tenant_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_templates_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"ocr_documents": {
                  Row: {
                    "confidence": number | null,"created_at": string,"created_by": string | null,"error": string | null,"file_name": string | null,"file_size": number | null,"id": string,"matched_order_id": string | null,"mime_type": string | null,"model": string | null,"parsed": Json | null,"processing_ms": number | null,"provider": string | null,"raw_text": string | null,"status": Database["public"]['Enums']["ocr_status"],"storage_bucket": string,"storage_path": string,"tenant_id": string,"updated_at": string,"vendor_order_no_guess": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "confidence"?: number | null,"created_at"?: string,"created_by"?: string | null,"error"?: string | null,"file_name"?: string | null,"file_size"?: number | null,"id"?: string,"matched_order_id"?: string | null,"mime_type"?: string | null,"model"?: string | null,"parsed"?: Json | null,"processing_ms"?: number | null,"provider"?: string | null,"raw_text"?: string | null,"status"?: Database["public"]['Enums']["ocr_status"],"storage_bucket"?: string,"storage_path": string,"tenant_id": string,"updated_at"?: string,"vendor_order_no_guess"?: string | null
                  }
                  Update: {
                    "confidence"?: number | null,"created_at"?: string,"created_by"?: string | null,"error"?: string | null,"file_name"?: string | null,"file_size"?: number | null,"id"?: string,"matched_order_id"?: string | null,"mime_type"?: string | null,"model"?: string | null,"parsed"?: Json | null,"processing_ms"?: number | null,"provider"?: string | null,"raw_text"?: string | null,"status"?: Database["public"]['Enums']["ocr_status"],"storage_bucket"?: string,"storage_path"?: string,"tenant_id"?: string,"updated_at"?: string,"vendor_order_no_guess"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ocr_documents_matched_order_fk"
      columns: ["matched_order_id"]
isOneToOne: false
      referencedRelation: "vendor_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ocr_documents_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "billing_period": string,"code": string,"created_at": string,"description_bn": string | null,"description_en": string | null,"features": NonNullable<Json>,"id": string,"is_active": boolean,"is_default": boolean,"is_public": boolean,"limits": NonNullable<Json>,"name_bn": string,"name_en": string,"price_bdt": number,"sort_order": number,"trial_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_period"?: string,"code": string,"created_at"?: string,"description_bn"?: string | null,"description_en"?: string | null,"features"?: NonNullable<Json>,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"is_public"?: boolean,"limits"?: NonNullable<Json>,"name_bn": string,"name_en": string,"price_bdt"?: number,"sort_order"?: number,"trial_days"?: number,"updated_at"?: string
                  }
                  Update: {
                    "billing_period"?: string,"code"?: string,"created_at"?: string,"description_bn"?: string | null,"description_en"?: string | null,"features"?: NonNullable<Json>,"id"?: string,"is_active"?: boolean,"is_default"?: boolean,"is_public"?: boolean,"limits"?: NonNullable<Json>,"name_bn"?: string,"name_en"?: string,"price_bdt"?: number,"sort_order"?: number,"trial_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"platform_settings": {
                  Row: {
                    "is_secret": boolean,"key": string,"label_bn": string | null,"label_en": string | null,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "is_secret"?: boolean,"key": string,"label_bn"?: string | null,"label_en"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Update: {
                    "is_secret"?: boolean,"key"?: string,"label_bn"?: string | null,"label_en"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"products": {
                  Row: {
                    "barcode": string | null,"brand": string | null,"category_id": string | null,"created_at": string,"created_by": string | null,"default_cost_price": number,"default_location_id": string | null,"default_sell_price": number,"generic_name": string | null,"id": string,"image_url": string | null,"is_active": boolean,"is_batch_tracked": boolean,"is_expiry_tracked": boolean,"is_menu_item": boolean,"manufacturer": string | null,"menu_available": boolean,"mrp": number | null,"name": string,"name_bn": string | null,"notes": string | null,"pack_size": string | null,"product_kind": Database["public"]['Enums']["product_kind"],"reorder_level": number,"reorder_qty": number,"requires_prescription": boolean,"sku": string,"tax_rate": number,"tenant_id": string,"unit_code": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode"?: string | null,"brand"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"default_cost_price"?: number,"default_location_id"?: string | null,"default_sell_price"?: number,"generic_name"?: string | null,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"is_batch_tracked"?: boolean,"is_expiry_tracked"?: boolean,"is_menu_item"?: boolean,"manufacturer"?: string | null,"menu_available"?: boolean,"mrp"?: number | null,"name": string,"name_bn"?: string | null,"notes"?: string | null,"pack_size"?: string | null,"product_kind"?: Database["public"]['Enums']["product_kind"],"reorder_level"?: number,"reorder_qty"?: number,"requires_prescription"?: boolean,"sku": string,"tax_rate"?: number,"tenant_id": string,"unit_code"?: string,"updated_at"?: string
                  }
                  Update: {
                    "barcode"?: string | null,"brand"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"default_cost_price"?: number,"default_location_id"?: string | null,"default_sell_price"?: number,"generic_name"?: string | null,"id"?: string,"image_url"?: string | null,"is_active"?: boolean,"is_batch_tracked"?: boolean,"is_expiry_tracked"?: boolean,"is_menu_item"?: boolean,"manufacturer"?: string | null,"menu_available"?: boolean,"mrp"?: number | null,"name"?: string,"name_bn"?: string | null,"notes"?: string | null,"pack_size"?: string | null,"product_kind"?: Database["public"]['Enums']["product_kind"],"reorder_level"?: number,"reorder_qty"?: number,"requires_prescription"?: boolean,"sku"?: string,"tax_rate"?: number,"tenant_id"?: string,"unit_code"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_default_location_id_fkey"
      columns: ["default_location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"email": string | null,"full_name": string | null,"id": string,"is_active": boolean,"is_demo": boolean,"last_login_at": string | null,"locale": string,"phone": string | null,"role": Database["public"]['Enums']["user_role"],"tenant_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"is_active"?: boolean,"is_demo"?: boolean,"last_login_at"?: string | null,"locale"?: string,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"tenant_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"is_active"?: boolean,"is_demo"?: boolean,"last_login_at"?: string | null,"locale"?: string,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"tenant_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_invoice_items": {
                  Row: {
                    "batch_id": string | null,"batch_no": string | null,"created_at": string,"discount": number,"exp_date": string | null,"free_qty": number,"id": string,"invoice_id": string,"line_total": number,"location_id": string | null,"lot_no": string | null,"mfg_date": string | null,"missing_fields": (string)[],"mrp": number | null,"ocr_confidence": number | null,"pack_size": string | null,"product_id": string | null,"qty": number,"raw_name": string | null,"sell_price": number | null,"tax_rate": number,"tenant_id": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"batch_no"?: string | null,"created_at"?: string,"discount"?: number,"exp_date"?: string | null,"free_qty"?: number,"id"?: string,"invoice_id": string,"line_total"?: number,"location_id"?: string | null,"lot_no"?: string | null,"mfg_date"?: string | null,"missing_fields"?: (string)[],"mrp"?: number | null,"ocr_confidence"?: number | null,"pack_size"?: string | null,"product_id"?: string | null,"qty"?: number,"raw_name"?: string | null,"sell_price"?: number | null,"tax_rate"?: number,"tenant_id": string,"unit_cost"?: number
                  }
                  Update: {
                    "batch_id"?: string | null,"batch_no"?: string | null,"created_at"?: string,"discount"?: number,"exp_date"?: string | null,"free_qty"?: number,"id"?: string,"invoice_id"?: string,"line_total"?: number,"location_id"?: string | null,"lot_no"?: string | null,"mfg_date"?: string | null,"missing_fields"?: (string)[],"mrp"?: number | null,"ocr_confidence"?: number | null,"pack_size"?: string | null,"product_id"?: string | null,"qty"?: number,"raw_name"?: string | null,"sell_price"?: number | null,"tax_rate"?: number,"tenant_id"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_invoice_items_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "stock_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoice_items_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_expiry_watch"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "purchase_invoice_items_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "purchase_invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoice_items_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoice_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoice_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "purchase_invoice_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "purchase_invoice_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "purchase_invoice_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "purchase_invoice_items_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"purchase_invoices": {
                  Row: {
                    "created_at": string,"created_by": string | null,"discount": number,"due_amount": number | null,"id": string,"invoice_date": string,"invoice_no": string,"note": string | null,"ocr_document_id": string | null,"other_charges": number,"paid_amount": number,"payment_status": Database["public"]['Enums']["payment_status"],"posted_at": string | null,"source": string,"status": Database["public"]['Enums']["doc_status"],"subtotal": number,"tax": number,"tenant_id": string,"total": number,"updated_at": string,"vendor_id": string,"vendor_order_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"discount"?: number,"due_amount"?: never,"id"?: string,"invoice_date"?: string,"invoice_no": string,"note"?: string | null,"ocr_document_id"?: string | null,"other_charges"?: number,"paid_amount"?: number,"payment_status"?: Database["public"]['Enums']["payment_status"],"posted_at"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["doc_status"],"subtotal"?: number,"tax"?: number,"tenant_id": string,"total"?: number,"updated_at"?: string,"vendor_id": string,"vendor_order_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"discount"?: number,"due_amount"?: never,"id"?: string,"invoice_date"?: string,"invoice_no"?: string,"note"?: string | null,"ocr_document_id"?: string | null,"other_charges"?: number,"paid_amount"?: number,"payment_status"?: Database["public"]['Enums']["payment_status"],"posted_at"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["doc_status"],"subtotal"?: number,"tax"?: number,"tenant_id"?: string,"total"?: number,"updated_at"?: string,"vendor_id"?: string,"vendor_order_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_invoices_ocr_document_id_fkey"
      columns: ["ocr_document_id"]
isOneToOne: false
      referencedRelation: "ocr_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoices_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoices_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoices_vendor_order_id_fkey"
      columns: ["vendor_order_id"]
isOneToOne: false
      referencedRelation: "vendor_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "created_at": string,"id": string,"ingredient_product_id": string,"is_optional": boolean,"note": string | null,"qty": number,"recipe_id": string,"tenant_id": string,"unit_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"ingredient_product_id": string,"is_optional"?: boolean,"note"?: string | null,"qty": number,"recipe_id": string,"tenant_id": string,"unit_code"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"ingredient_product_id"?: string,"is_optional"?: boolean,"note"?: string | null,"qty"?: number,"recipe_id"?: string,"tenant_id"?: string,"unit_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_ingredient_product_id_fkey"
      columns: ["ingredient_product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_ingredient_product_id_fkey"
      columns: ["ingredient_product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "recipe_ingredients_ingredient_product_id_fkey"
      columns: ["ingredient_product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "recipe_ingredients_ingredient_product_id_fkey"
      columns: ["ingredient_product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "recipe_ingredients_ingredient_product_id_fkey"
      columns: ["ingredient_product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["recipe_id"]
    },{
      foreignKeyName: "recipe_ingredients_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "created_at": string,"id": string,"instructions": string | null,"is_active": boolean,"menu_product_id": string,"name": string | null,"prep_minutes": number | null,"tenant_id": string,"updated_at": string,"yield_qty": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"instructions"?: string | null,"is_active"?: boolean,"menu_product_id": string,"name"?: string | null,"prep_minutes"?: number | null,"tenant_id": string,"updated_at"?: string,"yield_qty"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"instructions"?: string | null,"is_active"?: boolean,"menu_product_id"?: string,"name"?: string | null,"prep_minutes"?: number | null,"tenant_id"?: string,"updated_at"?: string,"yield_qty"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_menu_product_id_fkey"
      columns: ["menu_product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_menu_product_id_fkey"
      columns: ["menu_product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "recipes_menu_product_id_fkey"
      columns: ["menu_product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "recipes_menu_product_id_fkey"
      columns: ["menu_product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "recipes_menu_product_id_fkey"
      columns: ["menu_product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "recipes_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_order_items": {
                  Row: {
                    "consumed_at": string | null,"created_at": string,"discount": number,"id": string,"line_total": number,"note": string | null,"order_id": string,"product_id": string,"product_name_snapshot": string,"qty": number,"status": Database["public"]['Enums']["resto_item_status"],"tenant_id": string,"unit_price": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consumed_at"?: string | null,"created_at"?: string,"discount"?: number,"id"?: string,"line_total"?: number,"note"?: string | null,"order_id": string,"product_id": string,"product_name_snapshot": string,"qty": number,"status"?: Database["public"]['Enums']["resto_item_status"],"tenant_id": string,"unit_price"?: number,"updated_at"?: string
                  }
                  Update: {
                    "consumed_at"?: string | null,"created_at"?: string,"discount"?: number,"id"?: string,"line_total"?: number,"note"?: string | null,"order_id"?: string,"product_id"?: string,"product_name_snapshot"?: string,"qty"?: number,"status"?: Database["public"]['Enums']["resto_item_status"],"tenant_id"?: string,"unit_price"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "restaurant_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "restaurant_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "restaurant_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "restaurant_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "restaurant_order_items_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_orders": {
                  Row: {
                    "closed_at": string | null,"created_at": string,"created_by": string | null,"customer_id": string | null,"discount": number,"guest_name": string | null,"guest_phone": string | null,"guests": number | null,"id": string,"kitchen_at": string | null,"note": string | null,"opened_at": string,"order_no": string,"order_type": Database["public"]['Enums']["resto_order_type"],"sale_id": string | null,"served_at": string | null,"service_charge": number,"status": Database["public"]['Enums']["resto_order_status"],"subtotal": number,"table_id": string | null,"tenant_id": string,"total": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"discount"?: number,"guest_name"?: string | null,"guest_phone"?: string | null,"guests"?: number | null,"id"?: string,"kitchen_at"?: string | null,"note"?: string | null,"opened_at"?: string,"order_no": string,"order_type"?: Database["public"]['Enums']["resto_order_type"],"sale_id"?: string | null,"served_at"?: string | null,"service_charge"?: number,"status"?: Database["public"]['Enums']["resto_order_status"],"subtotal"?: number,"table_id"?: string | null,"tenant_id": string,"total"?: number,"updated_at"?: string
                  }
                  Update: {
                    "closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"customer_id"?: string | null,"discount"?: number,"guest_name"?: string | null,"guest_phone"?: string | null,"guests"?: number | null,"id"?: string,"kitchen_at"?: string | null,"note"?: string | null,"opened_at"?: string,"order_no"?: string,"order_type"?: Database["public"]['Enums']["resto_order_type"],"sale_id"?: string | null,"served_at"?: string | null,"service_charge"?: number,"status"?: Database["public"]['Enums']["resto_order_status"],"subtotal"?: number,"table_id"?: string | null,"tenant_id"?: string,"total"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_orders_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_baki_aging"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "restaurant_orders_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_orders_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "restaurant_tables"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_orders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_tables": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"location_id": string | null,"name": string,"seats": number,"sort_order": number,"status": Database["public"]['Enums']["table_status"],"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"location_id"?: string | null,"name": string,"seats"?: number,"sort_order"?: number,"status"?: Database["public"]['Enums']["table_status"],"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"location_id"?: string | null,"name"?: string,"seats"?: number,"sort_order"?: number,"status"?: Database["public"]['Enums']["table_status"],"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "restaurant_tables_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "restaurant_tables_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"sale_items": {
                  Row: {
                    "batch_id": string | null,"batch_no_snapshot": string | null,"created_at": string,"discount": number,"exp_date_snapshot": string | null,"id": string,"line_total": number,"location_path_snapshot": string | null,"product_id": string,"product_name_snapshot": string,"qty": number,"sale_id": string,"tax_rate": number,"tenant_id": string,"unit_code": string,"unit_cost": number,"unit_price": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"batch_no_snapshot"?: string | null,"created_at"?: string,"discount"?: number,"exp_date_snapshot"?: string | null,"id"?: string,"line_total"?: number,"location_path_snapshot"?: string | null,"product_id": string,"product_name_snapshot": string,"qty": number,"sale_id": string,"tax_rate"?: number,"tenant_id": string,"unit_code"?: string,"unit_cost"?: number,"unit_price"?: number
                  }
                  Update: {
                    "batch_id"?: string | null,"batch_no_snapshot"?: string | null,"created_at"?: string,"discount"?: number,"exp_date_snapshot"?: string | null,"id"?: string,"line_total"?: number,"location_path_snapshot"?: string | null,"product_id"?: string,"product_name_snapshot"?: string,"qty"?: number,"sale_id"?: string,"tax_rate"?: number,"tenant_id"?: string,"unit_code"?: string,"unit_cost"?: number,"unit_price"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "sale_items_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "stock_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_expiry_watch"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_sale_id_fkey"
      columns: ["sale_id"]
isOneToOne: false
      referencedRelation: "sales"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"sales": {
                  Row: {
                    "channel": Database["public"]['Enums']["sale_channel"],"cogs_amount": number,"created_at": string,"customer_id": string | null,"customer_name_snapshot": string | null,"customer_phone_snapshot": string | null,"discount": number,"due_amount": number | null,"id": string,"invoice_no": string,"note": string | null,"paid_amount": number,"payment_method": Database["public"]['Enums']["payment_method"],"round_off": number,"sale_type": Database["public"]['Enums']["sale_type"],"sold_at": string,"sold_by": string | null,"status": Database["public"]['Enums']["sale_status"],"subtotal": number,"tax": number,"tenant_id": string,"total": number,"updated_at": string,"void_reason": string | null,"voided_at": string | null,"voided_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: Database["public"]['Enums']["sale_channel"],"cogs_amount"?: number,"created_at"?: string,"customer_id"?: string | null,"customer_name_snapshot"?: string | null,"customer_phone_snapshot"?: string | null,"discount"?: number,"due_amount"?: never,"id"?: string,"invoice_no": string,"note"?: string | null,"paid_amount"?: number,"payment_method"?: Database["public"]['Enums']["payment_method"],"round_off"?: number,"sale_type"?: Database["public"]['Enums']["sale_type"],"sold_at"?: string,"sold_by"?: string | null,"status"?: Database["public"]['Enums']["sale_status"],"subtotal"?: number,"tax"?: number,"tenant_id": string,"total"?: number,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Update: {
                    "channel"?: Database["public"]['Enums']["sale_channel"],"cogs_amount"?: number,"created_at"?: string,"customer_id"?: string | null,"customer_name_snapshot"?: string | null,"customer_phone_snapshot"?: string | null,"discount"?: number,"due_amount"?: never,"id"?: string,"invoice_no"?: string,"note"?: string | null,"paid_amount"?: number,"payment_method"?: Database["public"]['Enums']["payment_method"],"round_off"?: number,"sale_type"?: Database["public"]['Enums']["sale_type"],"sold_at"?: string,"sold_by"?: string | null,"status"?: Database["public"]['Enums']["sale_status"],"subtotal"?: number,"tax"?: number,"tenant_id"?: string,"total"?: number,"updated_at"?: string,"void_reason"?: string | null,"voided_at"?: string | null,"voided_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "v_baki_aging"
      referencedColumns: ["customer_id"]
    },{
      foreignKeyName: "sales_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_batches": {
                  Row: {
                    "batch_no": string | null,"cost_price": number,"created_at": string,"exp_date": string | null,"id": string,"is_active": boolean,"location_id": string | null,"lot_no": string | null,"mfg_date": string | null,"mrp": number | null,"note": string | null,"product_id": string,"purchase_invoice_id": string | null,"qty_available": number,"qty_received": number,"received_at": string,"sell_price": number,"tenant_id": string,"updated_at": string,"vendor_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_no"?: string | null,"cost_price"?: number,"created_at"?: string,"exp_date"?: string | null,"id"?: string,"is_active"?: boolean,"location_id"?: string | null,"lot_no"?: string | null,"mfg_date"?: string | null,"mrp"?: number | null,"note"?: string | null,"product_id": string,"purchase_invoice_id"?: string | null,"qty_available"?: number,"qty_received"?: number,"received_at"?: string,"sell_price"?: number,"tenant_id": string,"updated_at"?: string,"vendor_id"?: string | null
                  }
                  Update: {
                    "batch_no"?: string | null,"cost_price"?: number,"created_at"?: string,"exp_date"?: string | null,"id"?: string,"is_active"?: boolean,"location_id"?: string | null,"lot_no"?: string | null,"mfg_date"?: string | null,"mrp"?: number | null,"note"?: string | null,"product_id"?: string,"purchase_invoice_id"?: string | null,"qty_available"?: number,"qty_received"?: number,"received_at"?: string,"sell_price"?: number,"tenant_id"?: string,"updated_at"?: string,"vendor_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_batches_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_batches_purchase_invoice_fk"
      columns: ["purchase_invoice_id"]
isOneToOne: false
      referencedRelation: "purchase_invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_batches_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_batches_vendor_fk"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "batch_id": string | null,"created_at": string,"created_by": string | null,"id": number,"location_id": string | null,"movement_type": Database["public"]['Enums']["movement_type"],"note": string | null,"product_id": string,"qty_delta": number,"ref_id": string | null,"ref_table": string | null,"tenant_id": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: number,"location_id"?: string | null,"movement_type": Database["public"]['Enums']["movement_type"],"note"?: string | null,"product_id": string,"qty_delta": number,"ref_id"?: string | null,"ref_table"?: string | null,"tenant_id": string,"unit_cost"?: number
                  }
                  Update: {
                    "batch_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: number,"location_id"?: string | null,"movement_type"?: Database["public"]['Enums']["movement_type"],"note"?: string | null,"product_id"?: string,"qty_delta"?: number,"ref_id"?: string | null,"ref_table"?: string | null,"tenant_id"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "stock_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_expiry_watch"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "stock_movements_location_id_fkey"
      columns: ["location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_movements_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_transfers": {
                  Row: {
                    "batch_id": string,"created_at": string,"created_by": string | null,"from_location_id": string | null,"id": string,"note": string | null,"qty": number,"tenant_id": string,"to_location_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "batch_id": string,"created_at"?: string,"created_by"?: string | null,"from_location_id"?: string | null,"id"?: string,"note"?: string | null,"qty": number,"tenant_id": string,"to_location_id": string
                  }
                  Update: {
                    "batch_id"?: string,"created_at"?: string,"created_by"?: string | null,"from_location_id"?: string | null,"id"?: string,"note"?: string | null,"qty"?: number,"tenant_id"?: string,"to_location_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_transfers_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "stock_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "v_expiry_watch"
      referencedColumns: ["batch_id"]
    },{
      foreignKeyName: "stock_transfers_from_location_id_fkey"
      columns: ["from_location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_transfers_to_location_id_fkey"
      columns: ["to_location_id"]
isOneToOne: false
      referencedRelation: "locations"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_addons": {
                  Row: {
                    "activated_at": string | null,"activated_by": string | null,"addon_id": string,"created_at": string,"expires_at": string | null,"id": string,"note": string | null,"price_override_bdt": number | null,"requested_at": string,"status": Database["public"]['Enums']["addon_status"],"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_at"?: string | null,"activated_by"?: string | null,"addon_id": string,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"note"?: string | null,"price_override_bdt"?: number | null,"requested_at"?: string,"status"?: Database["public"]['Enums']["addon_status"],"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "activated_at"?: string | null,"activated_by"?: string | null,"addon_id"?: string,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"note"?: string | null,"price_override_bdt"?: number | null,"requested_at"?: string,"status"?: Database["public"]['Enums']["addon_status"],"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_addons_addon_id_fkey"
      columns: ["addon_id"]
isOneToOne: false
      referencedRelation: "addons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tenant_addons_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_feature_flags": {
                  Row: {
                    "enabled": boolean,"flag_key": string,"id": string,"note": string | null,"tenant_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"flag_key": string,"id"?: string,"note"?: string | null,"tenant_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "enabled"?: boolean,"flag_key"?: string,"id"?: string,"note"?: string | null,"tenant_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_feature_flags_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenant_settings": {
                  Row: {
                    "allow_negative_stock": boolean,"baki_aging_buckets": (number)[],"baki_default_limit": number,"baki_enabled": boolean,"baki_reminder_after_days": number,"block_expired_sales": boolean,"dead_stock_days": number,"default_low_stock_qty": number,"expiry_alert_days": (number)[],"fefo_strict": boolean,"invoice_next_number": number,"invoice_prefix": string,"order_prefix": string,"purchase_prefix": string,"receipt_footer_bn": string | null,"receipt_footer_en": string | null,"receipt_width": string,"show_location_in_pos": boolean,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_negative_stock"?: boolean,"baki_aging_buckets"?: (number)[],"baki_default_limit"?: number,"baki_enabled"?: boolean,"baki_reminder_after_days"?: number,"block_expired_sales"?: boolean,"dead_stock_days"?: number,"default_low_stock_qty"?: number,"expiry_alert_days"?: (number)[],"fefo_strict"?: boolean,"invoice_next_number"?: number,"invoice_prefix"?: string,"order_prefix"?: string,"purchase_prefix"?: string,"receipt_footer_bn"?: string | null,"receipt_footer_en"?: string | null,"receipt_width"?: string,"show_location_in_pos"?: boolean,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "allow_negative_stock"?: boolean,"baki_aging_buckets"?: (number)[],"baki_default_limit"?: number,"baki_enabled"?: boolean,"baki_reminder_after_days"?: number,"block_expired_sales"?: boolean,"dead_stock_days"?: number,"default_low_stock_qty"?: number,"expiry_alert_days"?: (number)[],"fefo_strict"?: boolean,"invoice_next_number"?: number,"invoice_prefix"?: string,"order_prefix"?: string,"purchase_prefix"?: string,"receipt_footer_bn"?: string | null,"receipt_footer_en"?: string | null,"receipt_width"?: string,"show_location_in_pos"?: boolean,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenant_settings_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: true
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"tenants": {
                  Row: {
                    "address": string | null,"business_type": Database["public"]['Enums']["business_type"],"created_at": string,"currency": string,"email": string | null,"id": string,"is_active": boolean,"is_demo": boolean,"locale": string,"logo_url": string | null,"name": string,"notes": string | null,"owner_user_id": string | null,"phone": string | null,"plan_id": string | null,"slug": string,"subscription_status": Database["public"]['Enums']["subscription_status"],"timezone": string,"trial_ends_at": string,"trial_started_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"business_type": Database["public"]['Enums']["business_type"],"created_at"?: string,"currency"?: string,"email"?: string | null,"id"?: string,"is_active"?: boolean,"is_demo"?: boolean,"locale"?: string,"logo_url"?: string | null,"name": string,"notes"?: string | null,"owner_user_id"?: string | null,"phone"?: string | null,"plan_id"?: string | null,"slug": string,"subscription_status"?: Database["public"]['Enums']["subscription_status"],"timezone"?: string,"trial_ends_at"?: string,"trial_started_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address"?: string | null,"business_type"?: Database["public"]['Enums']["business_type"],"created_at"?: string,"currency"?: string,"email"?: string | null,"id"?: string,"is_active"?: boolean,"is_demo"?: boolean,"locale"?: string,"logo_url"?: string | null,"name"?: string,"notes"?: string | null,"owner_user_id"?: string | null,"phone"?: string | null,"plan_id"?: string | null,"slug"?: string,"subscription_status"?: Database["public"]['Enums']["subscription_status"],"timezone"?: string,"trial_ends_at"?: string,"trial_started_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tenants_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"units": {
                  Row: {
                    "allow_fraction": boolean,"base_code": string | null,"code": string,"created_at": string,"factor": number,"id": string,"name_bn": string,"name_en": string,"sort_order": number,"tenant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_fraction"?: boolean,"base_code"?: string | null,"code": string,"created_at"?: string,"factor"?: number,"id"?: string,"name_bn": string,"name_en": string,"sort_order"?: number,"tenant_id"?: string | null
                  }
                  Update: {
                    "allow_fraction"?: boolean,"base_code"?: string | null,"code"?: string,"created_at"?: string,"factor"?: number,"id"?: string,"name_bn"?: string,"name_en"?: string,"sort_order"?: number,"tenant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "units_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"vendor_order_items": {
                  Row: {
                    "created_at": string,"id": string,"note": string | null,"order_id": string,"pack_size": string | null,"product_id": string | null,"product_name_raw": string | null,"qty_ordered": number,"qty_received": number,"tenant_id": string,"unit_cost": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"note"?: string | null,"order_id": string,"pack_size"?: string | null,"product_id"?: string | null,"product_name_raw"?: string | null,"qty_ordered"?: number,"qty_received"?: number,"tenant_id": string,"unit_cost"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"note"?: string | null,"order_id"?: string,"pack_size"?: string | null,"product_id"?: string | null,"product_name_raw"?: string | null,"qty_ordered"?: number,"qty_received"?: number,"tenant_id"?: string,"unit_cost"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "vendor_orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendor_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendor_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "vendor_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "vendor_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "vendor_order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "vendor_order_items_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"vendor_orders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"expected_at": string | null,"id": string,"note": string | null,"order_no": string,"ordered_at": string,"rep_name": string | null,"status": Database["public"]['Enums']["vendor_order_status"],"tenant_id": string,"updated_at": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"expected_at"?: string | null,"id"?: string,"note"?: string | null,"order_no": string,"ordered_at"?: string,"rep_name"?: string | null,"status"?: Database["public"]['Enums']["vendor_order_status"],"tenant_id": string,"updated_at"?: string,"vendor_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"expected_at"?: string | null,"id"?: string,"note"?: string | null,"order_no"?: string,"ordered_at"?: string,"rep_name"?: string | null,"status"?: Database["public"]['Enums']["vendor_order_status"],"tenant_id"?: string,"updated_at"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_orders_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendor_orders_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"vendor_payments": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"id": string,"invoice_id": string | null,"method": Database["public"]['Enums']["payment_method"],"note": string | null,"paid_at": string,"reference": string | null,"tenant_id": string,"vendor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invoice_id"?: string | null,"method"?: Database["public"]['Enums']["payment_method"],"note"?: string | null,"paid_at"?: string,"reference"?: string | null,"tenant_id": string,"vendor_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invoice_id"?: string | null,"method"?: Database["public"]['Enums']["payment_method"],"note"?: string | null,"paid_at"?: string,"reference"?: string | null,"tenant_id"?: string,"vendor_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendor_payments_invoice_id_fkey"
      columns: ["invoice_id"]
isOneToOne: false
      referencedRelation: "purchase_invoices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendor_payments_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "vendor_payments_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"vendors": {
                  Row: {
                    "address": string | null,"company_name": string,"created_at": string,"current_due": number,"email": string | null,"id": string,"is_active": boolean,"notes": string | null,"opening_due": number,"payment_terms_days": number,"phone": string | null,"rep_designation": string | null,"rep_name": string | null,"rep_phone": string | null,"tenant_id": string,"updated_at": string,"visit_note": string | null,"visit_schedule": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"company_name": string,"created_at"?: string,"current_due"?: number,"email"?: string | null,"id"?: string,"is_active"?: boolean,"notes"?: string | null,"opening_due"?: number,"payment_terms_days"?: number,"phone"?: string | null,"rep_designation"?: string | null,"rep_name"?: string | null,"rep_phone"?: string | null,"tenant_id": string,"updated_at"?: string,"visit_note"?: string | null,"visit_schedule"?: NonNullable<Json>
                  }
                  Update: {
                    "address"?: string | null,"company_name"?: string,"created_at"?: string,"current_due"?: number,"email"?: string | null,"id"?: string,"is_active"?: boolean,"notes"?: string | null,"opening_due"?: number,"payment_terms_days"?: number,"phone"?: string | null,"rep_designation"?: string | null,"rep_name"?: string | null,"rep_phone"?: string | null,"tenant_id"?: string,"updated_at"?: string,"visit_note"?: string | null,"visit_schedule"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "vendors_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "v_baki_aging": {
                  Row: {
                    "bucket_0_30": number | null,"bucket_31_60": number | null,"bucket_61_90": number | null,"bucket_90_plus": number | null,"credit_limit": number,"customer_id": string,"customer_name": string,"customer_name_bn": string | null,"days_since_payment": number | null,"last_payment_at": string | null,"last_sale_at": string | null,"oldest_due_days": number | null,"phone": string | null,"tenant_id": string,"total_due": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "customers_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_baki_collection_daily": {
                  Row: {
                    "collected": number | null,"collection_date": string | null,"new_credit": number | null,"paying_customers": number | null,"payment_count": number | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "baki_transactions_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_dead_stock": {
                  Row: {
                    "capital_tied": number | null,"days_idle": number | null,"last_sold_at": string | null,"name": string,"oldest_received_at": string | null,"product_id": string,"qty_sellable": number | null,"sku": string,"sold_qty_90d": number | null,"stock_age_days": number | null,"tenant_id": string,"unit_code": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_expiry_watch": {
                  Row: {
                    "batch_id": string,"batch_no": string | null,"color_code": string | null,"cost_price": number,"days_left": number | null,"exp_date": string | null,"expiry_bucket": string | null,"generic_name": string | null,"location_path": string | null,"lot_no": string | null,"mfg_date": string | null,"product_id": string,"product_name": string,"qty_available": number,"sell_price": number,"tenant_id": string,"unit_code": string,"value_at_cost": number | null,"vendor_name": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_batches_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "stock_batches_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_menu_availability": {
                  Row: {
                    "category_id": string | null,"category_name": string | null,"image_url": string | null,"is_orderable": boolean | null,"limiting_ingredient": string | null,"manually_available": boolean,"max_servings": number | null,"name": string,"name_bn": string | null,"price": number,"product_id": string,"recipe_id": string | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_pnl_monthly": {
                  Row: {
                    "cogs": number | null,"credit_extended": number | null,"discounts": number | null,"gross_margin_pct": number | null,"gross_profit": number | null,"invoice_count": number | null,"period": string | null,"revenue_gross": number | null,"revenue_net": number | null,"tenant_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sales_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_product_stock": {
                  Row: {
                    "active_batches": number | null,"brand": string | null,"category_id": string | null,"category_name": string | null,"default_cost_price": number,"default_sell_price": number,"generic_name": string | null,"is_active": boolean,"is_batch_tracked": boolean,"is_expiry_tracked": boolean,"name": string,"name_bn": string | null,"nearest_exp_date": string | null,"pack_size": string | null,"pick_location": string | null,"product_id": string,"product_kind": Database["public"]['Enums']["product_kind"],"qty_expired": number | null,"qty_sellable": number | null,"qty_total": number | null,"reorder_level": number,"reorder_qty": number,"sku": string,"stock_status": string | null,"stock_value_cost": number | null,"stock_value_retail": number | null,"tenant_id": string,"unit_code": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_purchase_summary": {
                  Row: {
                    "due": number | null,"invoice_count": number | null,"paid": number | null,"period": string | null,"purchased": number | null,"tenant_id": string,"vendor_id": string,"vendor_name": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "purchase_invoices_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_invoices_vendor_id_fkey"
      columns: ["vendor_id"]
isOneToOne: false
      referencedRelation: "vendors"
      referencedColumns: ["id"]
    }
                  ]
                },"v_reorder_list": {
                  Row: {
                    "default_cost_price": number,"est_cost": number | null,"generic_name": string | null,"last_purchased_at": string | null,"last_vendor": string | null,"name": string,"name_bn": string | null,"pack_size": string | null,"product_id": string,"qty_sellable": number | null,"reorder_level": number,"sku": string,"stock_status": string | null,"suggest_qty": number | null,"tenant_id": string,"unit_code": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "products_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_sales_daily": {
                  Row: {
                    "avg_basket": number | null,"cash_collected": number | null,"cash_sales": number | null,"cogs": number | null,"credit_given": number | null,"credit_sales": number | null,"gross_profit": number | null,"gross_sales": number | null,"guest_invoices": number | null,"invoice_count": number | null,"sale_date": string | null,"tenant_id": string,"total_discount": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sales_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                },"v_top_products": {
                  Row: {
                    "cost": number | null,"last_sold_at": string | null,"product_id": string,"product_name": string,"profit": number | null,"qty_sold": number | null,"revenue": number | null,"sku": string,"tenant_id": string,"times_sold": number | null,"unit_code": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_dead_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_menu_availability"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_product_stock"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "v_reorder_list"
      referencedColumns: ["product_id"]
    },{
      foreignKeyName: "sale_items_tenant_id_fkey"
      columns: ["tenant_id"]
isOneToOne: false
      referencedRelation: "tenants"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "available_qty":
{ Args: { "p_product": string,"p_tenant"?: string }; Returns: number
                           },
"baki_recalculate":
{ Args: { "p_customer": string }; Returns: number
                           },
"bill_restaurant_order":
{ Args: { "p_customer"?: string,"p_order": string,"p_paid_amount"?: number,"p_payment_method"?: Database["public"]['Enums']["payment_method"] }; Returns: Json
                           },
"commit_purchase_invoice":
{ Args: { "p_invoice": string,"p_lines"?: Json }; Returns: Json
                           },
"create_sale":
{ Args: { "p_payload": Json }; Returns: Json
                           },
"dashboard_summary":
{ Args: { "p_tenant"?: string }; Returns: Json
                           },
"fefo_allocate":
{ Args: { "p_product": string,"p_qty": number,"p_tenant"?: string }; Returns: {
              "batch_id": string,"batch_no": string,"cost_price": number,"exp_date": string,"location_id": string,"location_path": string,"qty_take": number,"sell_price": number
            }[]
                           },
"menu_item_max_servings":
{ Args: { "p_menu_product": string,"p_tenant"?: string }; Returns: number
                           },
"platform_metrics":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"platform_tenants":
{ Args: Record<PropertyKey, never>; Returns: {
              "addon_status": string,"baki_outstanding": number,"business_type": Database["public"]['Enums']["business_type"],"created_at": string,"id": string,"is_active": boolean,"is_demo": boolean,"name": string,"owner_email": string,"plan_code": string,"plan_name": string,"product_count": number,"sales_count": number,"sales_total": number,"slug": string,"subscription_status": Database["public"]['Enums']["subscription_status"],"trial_ends_at": string,"user_count": number
            }[]
                           },
"post_purchase_invoice":
{ Args: { "p_invoice": string }; Returns: number
                           },
"record_baki_payment":
{ Args: { "p_amount": number,"p_customer": string,"p_method"?: Database["public"]['Enums']["payment_method"],"p_note"?: string,"p_occurred"?: string,"p_reference"?: string }; Returns: Json
                           },
"refresh_alerts":
{ Args: { "p_tenant"?: string }; Returns: number
                           },
"rls_isolation_report":
{ Args: Record<PropertyKey, never>; Returns: {
              "has_tenant_col": boolean,"policy_count": number,"rls_enabled": boolean,"rls_forced": boolean,"table_name": string,"verdict": string
            }[]
                           },
"tenant_features":
{ Args: { "p_tenant"?: string }; Returns: Json
                           },
"tenant_has_feature":
{ Args: { "p_flag": string,"p_tenant"?: string }; Returns: boolean
                           },
"void_sale":
{ Args: { "p_reason"?: string,"p_sale": string }; Returns: undefined
                           }
          }
          Enums: {
            "addon_status": "pending"|"active"|"disabled"|"expired","alert_severity": "info"|"warning"|"critical","alert_type": "low_stock"|"out_of_stock"|"expiry_90"|"expiry_60"|"expiry_30"|"expired"|"dead_stock"|"baki_overdue"|"vendor_due","baki_txn_type": "opening"|"credit_sale"|"payment"|"adjustment"|"write_off"|"sale_return","business_type": "grocery"|"pharmacy"|"restaurant","doc_status": "draft"|"posted"|"void","location_kind": "warehouse"|"store"|"rack","movement_type": "purchase"|"purchase_return"|"sale"|"sale_return"|"adjustment"|"transfer_in"|"transfer_out"|"wastage"|"recipe_consume"|"opening","notify_channel": "sms"|"whatsapp"|"email","notify_status": "preview"|"queued"|"sent"|"failed"|"blocked_unpaid","ocr_status": "uploaded"|"processing"|"parsed"|"failed"|"committed","payment_method": "cash"|"bkash"|"nagad"|"rocket"|"card"|"bank"|"credit"|"mixed","payment_status": "unpaid"|"partial"|"paid","product_kind": "goods"|"raw_material"|"menu_item","resto_item_status": "pending"|"preparing"|"ready"|"served"|"void","resto_order_status": "open"|"sent_to_kitchen"|"preparing"|"ready"|"served"|"billed"|"canceled","resto_order_type": "dine_in"|"takeaway"|"delivery","sale_channel": "pos"|"restaurant"|"online","sale_status": "completed"|"parked"|"void","sale_type": "cash"|"credit"|"mixed","subscription_status": "trialing"|"free"|"active"|"past_due"|"canceled"|"suspended","table_status": "free"|"occupied"|"reserved","user_role": "super_admin"|"owner"|"manager"|"cashier"|"staff","vendor_order_status": "open"|"partially_received"|"received"|"canceled"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"storage": {
          Tables: {
            "bucket_lifecycle_states": {
                  Row: {
                    "bucket_id": string,"claim_id": string | null,"claim_until": string | null,"continuation": Json | null,"failure_count": number,"generation": string | null,"last_completed_at": string | null,"last_error": Json | null,"last_result": Json | null,"last_started_at": string | null,"last_success_at": string | null,"next_run_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket_id": string,"claim_id"?: string | null,"claim_until"?: string | null,"continuation"?: Json | null,"failure_count"?: number,"generation"?: string | null,"last_completed_at"?: string | null,"last_error"?: Json | null,"last_result"?: Json | null,"last_started_at"?: string | null,"last_success_at"?: string | null,"next_run_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "bucket_id"?: string,"claim_id"?: string | null,"claim_until"?: string | null,"continuation"?: Json | null,"failure_count"?: number,"generation"?: string | null,"last_completed_at"?: string | null,"last_error"?: Json | null,"last_result"?: Json | null,"last_started_at"?: string | null,"last_success_at"?: string | null,"next_run_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bucket_lifecycle_states_bucket_id_fkey"
      columns: ["bucket_id"]
isOneToOne: true
      referencedRelation: "buckets"
      referencedColumns: ["id"]
    }
                  ]
                },"buckets": {
                  Row: {
                    "allowed_mime_types": (string)[] | null,"avif_autodetection": boolean | null,"created_at": string | null,"file_size_limit": number | null,"id": string,"lifecycle_configuration": Json | null,"lifecycle_configuration_generation": string | null,"name": string,"owner": string | null,"owner_id": string | null,"public": boolean | null,"type": Database["storage"]['Enums']["buckettype"],"updated_at": string | null,"versioning_status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allowed_mime_types"?: (string)[] | null,"avif_autodetection"?: boolean | null,"created_at"?: string | null,"file_size_limit"?: number | null,"id": string,"lifecycle_configuration"?: Json | null,"lifecycle_configuration_generation"?: string | null,"name": string,"owner"?: string | null,"owner_id"?: string | null,"public"?: boolean | null,"type"?: Database["storage"]['Enums']["buckettype"],"updated_at"?: string | null,"versioning_status"?: string
                  }
                  Update: {
                    "allowed_mime_types"?: (string)[] | null,"avif_autodetection"?: boolean | null,"created_at"?: string | null,"file_size_limit"?: number | null,"id"?: string,"lifecycle_configuration"?: Json | null,"lifecycle_configuration_generation"?: string | null,"name"?: string,"owner"?: string | null,"owner_id"?: string | null,"public"?: boolean | null,"type"?: Database["storage"]['Enums']["buckettype"],"updated_at"?: string | null,"versioning_status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"buckets_analytics": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"format": string,"id": string,"name": string,"type": Database["storage"]['Enums']["buckettype"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"format"?: string,"id"?: string,"name": string,"type"?: Database["storage"]['Enums']["buckettype"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"format"?: string,"id"?: string,"name"?: string,"type"?: Database["storage"]['Enums']["buckettype"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"buckets_vectors": {
                  Row: {
                    "created_at": string,"id": string,"type": Database["storage"]['Enums']["buckettype"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"type"?: Database["storage"]['Enums']["buckettype"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"type"?: Database["storage"]['Enums']["buckettype"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"iceberg_namespaces": {
                  Row: {
                    "bucket_name": string,"catalog_id": string,"created_at": string,"id": string,"metadata": NonNullable<Json>,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket_name": string,"catalog_id": string,"created_at"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "bucket_name"?: string,"catalog_id"?: string,"created_at"?: string,"id"?: string,"metadata"?: NonNullable<Json>,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "iceberg_namespaces_catalog_id_fkey"
      columns: ["catalog_id"]
isOneToOne: false
      referencedRelation: "buckets_analytics"
      referencedColumns: ["id"]
    }
                  ]
                },"iceberg_tables": {
                  Row: {
                    "bucket_name": string,"catalog_id": string,"created_at": string,"id": string,"location": string,"name": string,"namespace_id": string,"remote_table_id": string | null,"shard_id": string | null,"shard_key": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket_name": string,"catalog_id": string,"created_at"?: string,"id"?: string,"location": string,"name": string,"namespace_id": string,"remote_table_id"?: string | null,"shard_id"?: string | null,"shard_key"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "bucket_name"?: string,"catalog_id"?: string,"created_at"?: string,"id"?: string,"location"?: string,"name"?: string,"namespace_id"?: string,"remote_table_id"?: string | null,"shard_id"?: string | null,"shard_key"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "iceberg_tables_catalog_id_fkey"
      columns: ["catalog_id"]
isOneToOne: false
      referencedRelation: "buckets_analytics"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "iceberg_tables_namespace_id_fkey"
      columns: ["namespace_id"]
isOneToOne: false
      referencedRelation: "iceberg_namespaces"
      referencedColumns: ["id"]
    }
                  ]
                },"lifecycle_abandoned_artifacts": {
                  Row: {
                    "attempted_at": string,"bucket_id": string,"key": string,"name": string,"version": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempted_at"?: string,"bucket_id": string,"key": string,"name": string,"version"?: string | null
                  }
                  Update: {
                    "attempted_at"?: string,"bucket_id"?: string,"key"?: string,"name"?: string,"version"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"migrations": {
                  Row: {
                    "executed_at": string | null,"hash": string,"id": number,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "executed_at"?: string | null,"hash": string,"id": number,"name": string
                  }
                  Update: {
                    "executed_at"?: string | null,"hash"?: string,"id"?: number,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"objects": {
                  Row: {
                    "archived_at": string | null,"bucket_id": string | null,"created_at": string | null,"id": string,"is_delete_marker": boolean,"is_versioned": boolean,"last_accessed_at": string | null,"metadata": Json | null,"name": string | null,"owner": string | null,"owner_id": string | null,"path_tokens": (string)[] | null,"updated_at": string | null,"user_metadata": Json | null,"version": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"bucket_id"?: string | null,"created_at"?: string | null,"id"?: string,"is_delete_marker"?: boolean,"is_versioned"?: boolean,"last_accessed_at"?: string | null,"metadata"?: Json | null,"name"?: string | null,"owner"?: string | null,"owner_id"?: string | null,"path_tokens"?: never,"updated_at"?: string | null,"user_metadata"?: Json | null,"version"?: string | null
                  }
                  Update: {
                    "archived_at"?: string | null,"bucket_id"?: string | null,"created_at"?: string | null,"id"?: string,"is_delete_marker"?: boolean,"is_versioned"?: boolean,"last_accessed_at"?: string | null,"metadata"?: Json | null,"name"?: string | null,"owner"?: string | null,"owner_id"?: string | null,"path_tokens"?: never,"updated_at"?: string | null,"user_metadata"?: Json | null,"version"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "objects_bucketId_fkey"
      columns: ["bucket_id"]
isOneToOne: false
      referencedRelation: "buckets"
      referencedColumns: ["id"]
    }
                  ]
                },"s3_multipart_uploads": {
                  Row: {
                    "bucket_id": string,"created_at": string,"id": string,"in_progress_size": number,"key": string,"metadata": Json | null,"owner_id": string | null,"upload_signature": string,"user_metadata": Json | null,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket_id": string,"created_at"?: string,"id": string,"in_progress_size"?: number,"key": string,"metadata"?: Json | null,"owner_id"?: string | null,"upload_signature": string,"user_metadata"?: Json | null,"version": string
                  }
                  Update: {
                    "bucket_id"?: string,"created_at"?: string,"id"?: string,"in_progress_size"?: number,"key"?: string,"metadata"?: Json | null,"owner_id"?: string | null,"upload_signature"?: string,"user_metadata"?: Json | null,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "s3_multipart_uploads_bucket_id_fkey"
      columns: ["bucket_id"]
isOneToOne: false
      referencedRelation: "buckets"
      referencedColumns: ["id"]
    }
                  ]
                },"s3_multipart_uploads_parts": {
                  Row: {
                    "bucket_id": string,"created_at": string,"etag": string,"id": string,"key": string,"owner_id": string | null,"part_number": number,"size": number,"upload_id": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket_id": string,"created_at"?: string,"etag": string,"id"?: string,"key": string,"owner_id"?: string | null,"part_number": number,"size"?: number,"upload_id": string,"version": string
                  }
                  Update: {
                    "bucket_id"?: string,"created_at"?: string,"etag"?: string,"id"?: string,"key"?: string,"owner_id"?: string | null,"part_number"?: number,"size"?: number,"upload_id"?: string,"version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "s3_multipart_uploads_parts_bucket_id_fkey"
      columns: ["bucket_id"]
isOneToOne: false
      referencedRelation: "buckets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "s3_multipart_uploads_parts_upload_id_fkey"
      columns: ["upload_id"]
isOneToOne: false
      referencedRelation: "s3_multipart_uploads"
      referencedColumns: ["id"]
    }
                  ]
                },"vector_indexes": {
                  Row: {
                    "bucket_id": string,"created_at": string,"data_type": string,"dimension": number,"distance_metric": string,"id": string,"metadata_configuration": Json | null,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bucket_id": string,"created_at"?: string,"data_type": string,"dimension": number,"distance_metric": string,"id"?: string,"metadata_configuration"?: Json | null,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "bucket_id"?: string,"created_at"?: string,"data_type"?: string,"dimension"?: number,"distance_metric"?: string,"id"?: string,"metadata_configuration"?: Json | null,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "vector_indexes_bucket_id_fkey"
      columns: ["bucket_id"]
isOneToOne: false
      referencedRelation: "buckets_vectors"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "allow_any_operation":
{ Args: { "expected_operations": (string)[] }; Returns: boolean
                           },
"allow_only_operation":
{ Args: { "expected_operation": string }; Returns: boolean
                           },
"can_insert_object":
{ Args: { "bucketid": string,"metadata": Json,"name": string,"owner": string }; Returns: undefined
                           },
"delete_lifecycle_objects":
{ Args: { "object_ids": (string)[] }; Returns: {
              "id": string,"is_delete_marker": boolean,"metadata": Json
            }[]
                           },
"extension":
{ Args: { "name": string }; Returns: string
                           },
"filename":
{ Args: { "name": string }; Returns: string
                           },
"foldername":
{ Args: { "name": string }; Returns: (string)[]
                           },
"get_common_prefix":
{ Args: { "p_delimiter": string,"p_key": string,"p_prefix": string }; Returns: string
                           },
"get_size_by_bucket":
{ Args: { "delete_markers"?: string,"noncurrent_versions"?: string }; Returns: {
              "bucket_id": string,"size": number
            }[]
                           },
"list_multipart_uploads_with_delimiter":
{ Args: { "bucket_id": string,"delimiter_param": string,"max_keys"?: number,"next_key_token"?: string,"next_upload_token"?: string,"prefix_param": string,"raw_prefix_param"?: string }; Returns: {
              "created_at": string,"id": string,"key": string
            }[]
                           },
"list_objects_with_delimiter":
{ Args: { "_bucket_id": string,"delete_markers"?: string,"delimiter_param": string,"max_keys"?: number,"next_token"?: string,"next_token_archived_at"?: string,"next_token_version"?: string,"noncurrent_versions"?: string,"prefix_param": string,"sort_order"?: string,"start_after"?: string }; Returns: {
              "archived_at": string,"created_at": string,"id": string,"is_delete_marker": boolean,"is_versioned": boolean,"last_accessed_at": string,"metadata": Json,"name": string,"updated_at": string,"version": string
            }[]
                           },
"operation":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"reconcile_lifecycle_state":
{ Args: { "policy_changed": boolean,"target_bucket_id": string }; Returns: undefined
                           },
"search":
{ Args: { "bucketname": string,"delete_markers"?: string,"levels"?: number,"limits"?: number,"noncurrent_versions"?: string,"offsets"?: number,"prefix": string,"search"?: string,"sortcolumn"?: string,"sortorder"?: string }; Returns: {
              "archived_at": string,"created_at": string,"id": string,"is_delete_marker": boolean,"is_versioned": boolean,"last_accessed_at": string,"metadata": Json,"name": string,"updated_at": string,"version": string
            }[]
                           },
"search_by_timestamp":
{ Args: { "delete_markers"?: string,"noncurrent_versions"?: string,"p_bucket_id": string,"p_level": number,"p_limit": number,"p_prefix": string,"p_sort_column": string,"p_sort_column_after": string,"p_sort_order": string,"p_start_after": string,"p_start_after_version"?: string }; Returns: {
              "archived_at": string,"created_at": string,"id": string,"is_delete_marker": boolean,"is_versioned": boolean,"key": string,"last_accessed_at": string,"metadata": Json,"name": string,"updated_at": string,"version": string
            }[]
                           },
"search_v2":
{ Args: { "bucket_name": string,"delete_markers"?: string,"levels"?: number,"limits"?: number,"noncurrent_versions"?: string,"prefix": string,"sort_column"?: string,"sort_column_after"?: string,"sort_order"?: string,"start_after"?: string,"start_after_archived_at"?: string,"start_after_is_continuation"?: boolean,"start_after_version"?: string }; Returns: {
              "archived_at": string,"created_at": string,"id": string,"is_delete_marker": boolean,"is_versioned": boolean,"key": string,"last_accessed_at": string,"metadata": Json,"name": string,"updated_at": string,"version": string
            }[]
                           }
          }
          Enums: {
            "buckettype": "STANDARD"|"ANALYTICS"|"VECTOR"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "addon_status": ["pending", "active", "disabled", "expired"],"alert_severity": ["info", "warning", "critical"],"alert_type": ["low_stock", "out_of_stock", "expiry_90", "expiry_60", "expiry_30", "expired", "dead_stock", "baki_overdue", "vendor_due"],"baki_txn_type": ["opening", "credit_sale", "payment", "adjustment", "write_off", "sale_return"],"business_type": ["grocery", "pharmacy", "restaurant"],"doc_status": ["draft", "posted", "void"],"location_kind": ["warehouse", "store", "rack"],"movement_type": ["purchase", "purchase_return", "sale", "sale_return", "adjustment", "transfer_in", "transfer_out", "wastage", "recipe_consume", "opening"],"notify_channel": ["sms", "whatsapp", "email"],"notify_status": ["preview", "queued", "sent", "failed", "blocked_unpaid"],"ocr_status": ["uploaded", "processing", "parsed", "failed", "committed"],"payment_method": ["cash", "bkash", "nagad", "rocket", "card", "bank", "credit", "mixed"],"payment_status": ["unpaid", "partial", "paid"],"product_kind": ["goods", "raw_material", "menu_item"],"resto_item_status": ["pending", "preparing", "ready", "served", "void"],"resto_order_status": ["open", "sent_to_kitchen", "preparing", "ready", "served", "billed", "canceled"],"resto_order_type": ["dine_in", "takeaway", "delivery"],"sale_channel": ["pos", "restaurant", "online"],"sale_status": ["completed", "parked", "void"],"sale_type": ["cash", "credit", "mixed"],"subscription_status": ["trialing", "free", "active", "past_due", "canceled", "suspended"],"table_status": ["free", "occupied", "reserved"],"user_role": ["super_admin", "owner", "manager", "cashier", "staff"],"vendor_order_status": ["open", "partially_received", "received", "canceled"]
          }
        },"storage": {
          Enums: {
            "buckettype": ["STANDARD", "ANALYTICS", "VECTOR"]
          }
        }
} as const
