import path from 'node:path'
import { fileURLToPath } from "node:url";


function configureOpenApiDoc() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  
  return {
    definition: {
      openapi: '3.0.0',
      info: {
        title: 'Capcinku API',
        version: '1.0.0',
      },
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
          refreshCookie: {
            type: 'apiKey',
            in: 'cookie',
            name: 'capcinku_refresh',
          },
        },
        schemas: {
          RegisterRequest: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: {
                type: 'string',
                minLength: 1,
                maxLength: 100,
                nullable: true,
              },
              email: { type: 'string', format: 'email', maxLength: 254 },
              password: { type: 'string', minLength: 8, maxLength: 128 },
            },
            required: ['email', 'password'],
          },
          LoginRequest: {
            type: 'object',
            additionalProperties: false,
            properties: {
              email: { type: 'string', format: 'email', maxLength: 254 },
              password: { type: 'string', minLength: 8, maxLength: 128 },
            },
            required: ['email', 'password'],
          },
          EmailRequest: {
            type: 'object',
            additionalProperties: false,
            properties: {
              email: { type: 'string', format: 'email', maxLength: 254 },
            },
            required: ['email'],
          },
          ChangeUserPasswordRequest: {
            type: 'object',
            additionalProperties: false,
            properties: {
              userId: { type: 'integer', minimum: 1 },
              newPassword: { type: 'string', minLength: 8, maxLength: 128 },
            },
            required: ['userId', 'newPassword'],
          },
          CreateTransactionItemDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              productId: { type: 'integer', minimum: 1 },
              quantity: { type: 'integer', minimum: 1 },
            },
            required: ['productId', 'quantity'],
          },
          CreateTransactionRequestDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              items: {
                type: 'array',
                minItems: 1,
                maxItems: 100,
                items: { $ref: '#/components/schemas/CreateTransactionItemDTO' },
              },
              amountPaid: { type: 'number', minimum: 0, maximum: 9999999999.99 },
              paymentMethod: { type: 'string', enum: ['CASH', 'CASHLESS'] },
            },
            required: ['items', 'amountPaid', 'paymentMethod'],
          },
          TransactionDetailDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              transactionId: { type: 'integer' },
              productId: { type: 'integer' },
              productName: { type: 'string' },
              quantity: { type: 'integer' },
              price: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              subtotal: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              createdAt: { type: 'string', format: 'date-time' },
            },
            required: [
              'id',
              'transactionId',
              'productId',
              'productName',
              'quantity',
              'price',
              'subtotal',
              'createdAt',
            ],
          },
          TransactionDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              transactionNumber: { type: 'string' },
              userId: { type: 'integer' },
              totalPrice: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              amountPaid: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              changeAmount: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              paymentMethod: { type: 'string', enum: ['CASH', 'CASHLESS'] },
              status: { type: 'string', enum: ['COMPLETED', 'CANCELLED'] },
              createdAt: { type: 'string', format: 'date-time' },
              details: {
                type: 'array',
                items: { $ref: '#/components/schemas/TransactionDetailDTO' },
              },
            },
            required: [
              'id',
              'transactionNumber',
              'userId',
              'totalPrice',
              'amountPaid',
              'changeAmount',
              'paymentMethod',
              'status',
              'createdAt',
              'details',
            ],
          },
          CreateTransactionResponseDTO: {
            type: 'object',
            properties: {
              transaction: { $ref: '#/components/schemas/TransactionDTO' },
            },
            required: ['transaction'],
          },
          CreateTransactionRecapRequestDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              actualMoneyInCash: { type: 'number', minimum: 0, maximum: 9999999999.99 },
              actualMoneyInCashless: { type: 'number', minimum: 0, maximum: 9999999999.99 },
              totalSales: { type: 'number', minimum: 0, maximum: 9999999999.99 },
              recordedCashPayment: { type: 'number', minimum: 0, maximum: 9999999999.99 },
              recordedCashlessPayment: { type: 'number', minimum: 0, maximum: 9999999999.99 },
              totalCincauSold: { type: 'number', minimum: 0, maximum: 9999999999.999 },
              note: { type: 'string', maxLength: 500, nullable: true },
            },
            required: [
              'actualMoneyInCash',
              'actualMoneyInCashless',
              'totalSales',
              'recordedCashPayment',
              'recordedCashlessPayment',
              'totalCincauSold',
            ],
          },
          TransactionRecapDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              transactionId: { type: 'integer' },
              userId: { type: 'integer' },
              actualMoneyInCash: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              actualMoneyInCashless: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              totalSales: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              recordedCashPayment: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              recordedCashlessPayment: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              totalCincauSold: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              note: { type: 'string', nullable: true },
              createdAt: { type: 'string', format: 'date-time' },
            },
            required: [
              'id',
              'transactionId',
              'userId',
              'actualMoneyInCash',
              'actualMoneyInCashless',
              'totalSales',
              'recordedCashPayment',
              'recordedCashlessPayment',
              'totalCincauSold',
              'note',
              'createdAt',
            ],
          },
          CreateTransactionRecapResponseDTO: {
            type: 'object',
            properties: {
              recap: { $ref: '#/components/schemas/TransactionRecapDTO' },
            },
            required: ['recap'],
          },
          CreateProductRequestDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 100 },
              size: {
                type: 'string',
                enum: ['SMALL', 'MEDIUM', 'LARGE'],
                nullable: true,
              },
              price: { type: 'number', minimum: 0, maximum: 9999999999.99 },
              recipes: {
                type: 'array',
                minItems: 1,
                maxItems: 100,
                items: { $ref: '#/components/schemas/ProductRecipeInputDTO' },
              },
            },
            required: ['name', 'price', 'recipes'],
          },
          UpdateProductRequestDTO: {
            type: 'object',
            additionalProperties: false,
            minProperties: 1,
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 100 },
              size: {
                type: 'string',
                enum: ['SMALL', 'MEDIUM', 'LARGE'],
                nullable: true,
              },
              price: { type: 'number', minimum: 0, maximum: 9999999999.99 },
              isActive: { type: 'boolean' },
              recipes: {
                type: 'array',
                minItems: 1,
                maxItems: 100,
                items: { $ref: '#/components/schemas/ProductRecipeInputDTO' },
              },
            },
          },
          ProductRecipeInputDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              inventoryItemId: { type: 'integer', minimum: 1 },
              quantity: {
                type: 'number',
                minimum: 0,
                exclusiveMinimum: true,
                maximum: 9999999999.999,
              },
            },
            required: ['inventoryItemId', 'quantity'],
          },
          ProductRecipeDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              productId: { type: 'integer' },
              inventoryItemId: { type: 'integer' },
              quantity: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              createdAt: { type: 'string', format: 'date-time' },
              updatedAt: { type: 'string', format: 'date-time' },
              inventoryItem: { $ref: '#/components/schemas/InventoryItemDTO' },
            },
            required: [
              'id',
              'productId',
              'inventoryItemId',
              'quantity',
              'createdAt',
              'updatedAt',
              'inventoryItem',
            ],
          },
          ProductDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              name: { type: 'string' },
              size: {
                type: 'string',
                enum: ['SMALL', 'MEDIUM', 'LARGE'],
                nullable: true,
              },
              price: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              isActive: { type: 'boolean' },
              recipes: {
                type: 'array',
                items: { $ref: '#/components/schemas/ProductRecipeDTO' },
              },
              createdAt: { type: 'string', format: 'date-time' },
              updatedAt: { type: 'string', format: 'date-time' },
            },
            required: [
              'id',
              'name',
              'price',
              'isActive',
              'recipes',
              'createdAt',
              'updatedAt',
            ],
          },
          ProductResponseDTO: {
            type: 'object',
            properties: {
              product: { $ref: '#/components/schemas/ProductDTO' },
            },
            required: ['product'],
          },
          ProductListResponseDTO: {
            type: 'object',
            properties: {
              products: {
                type: 'array',
                items: { $ref: '#/components/schemas/ProductDTO' },
              },
            },
            required: ['products'],
          },
          CreateInventoryItemRequestDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 100 },
              unit: { type: 'string', minLength: 1, maxLength: 30 },
              shelfLifeDays: {
                type: 'integer',
                minimum: 1,
                maximum: 36500,
                nullable: true,
              },
            },
            required: ['name', 'unit'],
          },
          UpdateInventoryItemRequestDTO: {
            type: 'object',
            additionalProperties: false,
            minProperties: 1,
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 100 },
              unit: { type: 'string', minLength: 1, maxLength: 30 },
              shelfLifeDays: {
                type: 'integer',
                minimum: 1,
                maximum: 36500,
                nullable: true,
              },
            },
          },
          InventoryItemDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              name: { type: 'string' },
              unit: { type: 'string' },
              stock: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              shelfLifeDays: { type: 'integer', nullable: true },
              createdAt: { type: 'string', format: 'date-time' },
              updatedAt: { type: 'string', format: 'date-time' },
            },
            required: [
              'id',
              'name',
              'unit',
              'stock',
              'shelfLifeDays',
              'createdAt',
              'updatedAt',
            ],
          },
          InventoryItemResponseDTO: {
            type: 'object',
            properties: {
              inventoryItem: { $ref: '#/components/schemas/InventoryItemDTO' },
            },
            required: ['inventoryItem'],
          },
          InventoryItemListResponseDTO: {
            type: 'object',
            properties: {
              inventoryItems: {
                type: 'array',
                items: { $ref: '#/components/schemas/InventoryItemDTO' },
              },
            },
            required: ['inventoryItems'],
          },
          CreateRestockRequestDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              quantity: {
                type: 'number',
                minimum: 0,
                exclusiveMinimum: true,
                maximum: 9999999999.999,
              },
              receivedAt: { type: 'string', format: 'date-time' },
              expiresAt: {
                type: 'string',
                format: 'date-time',
                nullable: true,
              },
              notes: { type: 'string', maxLength: 500, nullable: true },
            },
            required: ['quantity'],
          },
          InventoryBatchDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              inventoryItemId: { type: 'integer' },
              quantityReceived: {
                type: 'string',
                pattern: '^-?\\d+(\\.\\d+)?$',
              },
              quantityRemaining: {
                type: 'string',
                pattern: '^-?\\d+(\\.\\d+)?$',
              },
              receivedAt: { type: 'string', format: 'date-time' },
              expiresAt: {
                type: 'string',
                format: 'date-time',
                nullable: true,
              },
              createdAt: { type: 'string', format: 'date-time' },
            },
            required: [
              'id',
              'inventoryItemId',
              'quantityReceived',
              'quantityRemaining',
              'receivedAt',
              'expiresAt',
              'createdAt',
            ],
          },
          StockMovementDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              inventoryItemId: { type: 'integer' },
              inventoryBatchId: { type: 'integer', nullable: true },
              userId: { type: 'integer' },
              transactionId: { type: 'integer', nullable: true },
              type: {
                type: 'string',
                enum: ['RESTOCK', 'SALE', 'ADJUSTMENT', 'WASTE'],
              },
              quantity: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              stockBefore: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              stockAfter: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              notes: { type: 'string', nullable: true },
              createdAt: { type: 'string', format: 'date-time' },
            },
            required: [
              'id',
              'inventoryItemId',
              'inventoryBatchId',
              'userId',
              'transactionId',
              'type',
              'quantity',
              'stockBefore',
              'stockAfter',
              'notes',
              'createdAt',
            ],
          },
          StockMovementWithItemDTO: {
            allOf: [
              { $ref: '#/components/schemas/StockMovementDTO' },
              {
                type: 'object',
                properties: {
                  inventoryItem: {
                    $ref: '#/components/schemas/InventoryItemDTO',
                  },
                },
                required: ['inventoryItem'],
              },
            ],
          },
          RestockResponseDTO: {
            type: 'object',
            properties: {
              batch: { $ref: '#/components/schemas/InventoryBatchDTO' },
              movement: { $ref: '#/components/schemas/StockMovementDTO' },
            },
            required: ['batch', 'movement'],
          },
          StockMovementListResponseDTO: {
            type: 'object',
            properties: {
              movements: {
                type: 'array',
                items: { $ref: '#/components/schemas/StockMovementWithItemDTO' },
              },
            },
            required: ['movements'],
          },
          InventoryExpiryBatchDTO: {
            allOf: [
              { $ref: '#/components/schemas/InventoryBatchDTO' },
              {
                type: 'object',
                properties: {
                  status: {
                    type: 'string',
                    enum: ['EXPIRED', 'USABLE', 'NO_EXPIRY'],
                  },
                },
                required: ['status'],
              },
            ],
          },
          InventoryExpiryItemDTO: {
            type: 'object',
            properties: {
              inventoryItemId: { type: 'integer' },
              name: { type: 'string' },
              unit: { type: 'string' },
              expiredStock: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              usableStock: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              unknownExpiryStock: {
                type: 'string',
                pattern: '^-?\\d+(\\.\\d+)?$',
              },
              notExpiredStock: {
                type: 'string',
                pattern: '^-?\\d+(\\.\\d+)?$',
              },
              batches: {
                type: 'array',
                items: { $ref: '#/components/schemas/InventoryExpiryBatchDTO' },
              },
            },
            required: [
              'inventoryItemId',
              'name',
              'unit',
              'expiredStock',
              'usableStock',
              'unknownExpiryStock',
              'notExpiredStock',
              'batches',
            ],
          },
          InventoryExpiryTotalsDTO: {
            type: 'object',
            properties: {
              expiredStock: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              usableStock: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              unknownExpiryStock: {
                type: 'string',
                pattern: '^-?\\d+(\\.\\d+)?$',
              },
              notExpiredStock: {
                type: 'string',
                pattern: '^-?\\d+(\\.\\d+)?$',
              },
            },
            required: [
              'expiredStock',
              'usableStock',
              'unknownExpiryStock',
              'notExpiredStock',
            ],
          },
          InventoryExpiryReportDTO: {
            type: 'object',
            properties: {
              asOf: { type: 'string', format: 'date-time' },
              items: {
                type: 'array',
                items: { $ref: '#/components/schemas/InventoryExpiryItemDTO' },
              },
              totals: {
                $ref: '#/components/schemas/InventoryExpiryTotalsDTO',
              },
            },
            required: ['asOf', 'items', 'totals'],
          },
          DiscardStockBatchRequestDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              quantity: {
                type: 'number',
                minimum: 0,
                exclusiveMinimum: true,
                maximum: 9999999999.999,
              },
              notes: { type: 'string', maxLength: 500, nullable: true },
            },
            required: ['quantity'],
          },
          StockMovementResponseDTO: {
            type: 'object',
            properties: {
              movement: { $ref: '#/components/schemas/StockMovementDTO' },
            },
            required: ['movement'],
          },
          AuthUser: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              email: { type: 'string', format: 'email' },
              name: { type: 'string', nullable: true },
              role: { type: 'string', enum: ['admin', 'employee'] },
              advancedModeEnabled: { type: 'boolean' },
            },
            required: ['id', 'email', 'name', 'role', 'advancedModeEnabled'],
          },
          AuthSession: {
            type: 'object',
            properties: {
              accessToken: { type: 'string' },
              tokenType: { type: 'string', enum: ['Bearer'] },
              expiresIn: { type: 'integer', minimum: 1 },
              user: { $ref: '#/components/schemas/AuthUser' },
            },
            required: ['accessToken', 'tokenType', 'expiresIn', 'user'],
          },
          ForgotPasswordResponse: {
            type: 'object',
            properties: {
              message: { type: 'string' },
            },
            required: ['message'],
          },
          ValidationErrorResponse: {
            type: 'object',
            properties: {
              message: { type: 'string', enum: ['Validation failed'] },
              errors: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    field: { type: 'string' },
                    message: { type: 'string' },
                  },
                  required: ['field', 'message'],
                },
              },
            },
            required: ['message', 'errors'],
          },
          ErrorResponse: {
            type: 'object',
            properties: {
              message: { type: 'string' },
            },
            required: ['message'],
          },
          UpdateProfileRequest: {
            type: 'object',
            additionalProperties: false,
            minProperties: 1,
            properties: {
              name: {
                type: 'string',
                minLength: 1,
                maxLength: 100,
                nullable: true,
              },
              email: { type: 'string', format: 'email', maxLength: 254 },
            },
          },
          AdminUserDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              email: { type: 'string', format: 'email' },
              name: { type: 'string', nullable: true },
              role: { type: 'string', enum: ['admin', 'employee'] },
              isActive: { type: 'boolean' },
              advancedModeEnabled: { type: 'boolean' },
              createdAt: { type: 'string', format: 'date-time' },
            },
            required: ['id', 'email', 'name', 'role', 'isActive', 'advancedModeEnabled'],
          },
          AdminUserResponseDTO: {
            type: 'object',
            properties: {
              user: { $ref: '#/components/schemas/AdminUserDTO' },
            },
            required: ['user'],
          },
          AdminUserListResponseDTO: {
            type: 'object',
            properties: {
              users: {
                type: 'array',
                items: { $ref: '#/components/schemas/AdminUserDTO' },
              },
            },
            required: ['users'],
          },
          CreateAdminUserRequestDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 100, nullable: true },
              email: { type: 'string', format: 'email', maxLength: 254 },
              password: { type: 'string', minLength: 8, maxLength: 128 },
              role: { type: 'string', enum: ['admin', 'employee'] },
              advancedModeEnabled: { type: 'boolean', default: false },
            },
            required: ['email', 'password', 'role'],
          },
          UpdateAdminUserRequestDTO: {
            type: 'object',
            additionalProperties: false,
            minProperties: 1,
            properties: {
              name: { type: 'string', minLength: 1, maxLength: 100, nullable: true },
              email: { type: 'string', format: 'email', maxLength: 254 },
              password: { type: 'string', minLength: 8, maxLength: 128 },
              role: { type: 'string', enum: ['admin', 'employee'] },
              isActive: { type: 'boolean' },
              advancedModeEnabled: { type: 'boolean' },
            },
          },
          TransactionListResponseDTO: {
            type: 'object',
            properties: {
              transactions: {
                type: 'array',
                items: { $ref: '#/components/schemas/TransactionDTO' },
              },
            },
            required: ['transactions'],
          },
          TransactionRecapSummaryDTO: {
            type: 'object',
            properties: {
              count: { type: 'integer' },
              totalActualCash: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              totalActualCashless: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              totalSales: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              totalRecordedCash: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              totalRecordedCashless: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              totalCincauSold: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
            },
            required: [
              'count',
              'totalActualCash',
              'totalActualCashless',
              'totalSales',
              'totalRecordedCash',
              'totalRecordedCashless',
              'totalCincauSold',
            ],
          },
          TransactionRecapListResponseDTO: {
            type: 'object',
            properties: {
              recaps: {
                type: 'array',
                items: { $ref: '#/components/schemas/TransactionRecapDTO' },
              },
              summary: { $ref: '#/components/schemas/TransactionRecapSummaryDTO' },
            },
            required: ['recaps', 'summary'],
          },
          WasteRecordDTO: {
            type: 'object',
            properties: {
              id: { type: 'integer' },
              inventoryItemId: { type: 'integer' },
              inventoryBatchId: { type: 'integer', nullable: true },
              quantity: { type: 'string', pattern: '^-?\\d+(\\.\\d+)?$' },
              notes: { type: 'string', nullable: true },
              restoredAt: { type: 'string', format: 'date-time', nullable: true },
              canRestore: { type: 'boolean' },
              expiresAt: { type: 'string', format: 'date-time' },
              createdAt: { type: 'string', format: 'date-time' },
            },
            required: ['id', 'inventoryItemId', 'quantity', 'canRestore', 'expiresAt'],
          },
          WasteListResponseDTO: {
            type: 'object',
            properties: {
              waste: {
                type: 'array',
                items: { $ref: '#/components/schemas/WasteRecordDTO' },
              },
            },
            required: ['waste'],
          },
          RestoreWasteRequestDTO: {
            type: 'object',
            additionalProperties: false,
            properties: {
              notes: { type: 'string', maxLength: 500, nullable: true },
            },
          },
          RestoreWasteResponseDTO: {
            type: 'object',
            properties: {
              restoredMovement: { $ref: '#/components/schemas/StockMovementDTO' },
              adjustmentMovement: { $ref: '#/components/schemas/StockMovementDTO' },
            },
            required: ['restoredMovement', 'adjustmentMovement'],
          },
          PurgeWasteResponseDTO: {
            type: 'object',
            properties: {
              purgedCount: { type: 'integer' },
            },
            required: ['purgedCount'],
          },
          EditBatchRequestDTO: {
            type: 'object',
            properties: {
              quantityRemaining: { type: 'integer' },
              expiresAt: { type: 'string', format: 'date-time' },
              notes: { type: 'string', maxLength: 500, nullable: true },
            }
          },
          EditBatchResponseDTO: {
            type: 'object',
            properties: {
              batch: { $ref: '#/components/schemas/InventoryBatchDTO' },
              movement: { $ref: '#/components/schemas/StockMovementDTO' },
            },
            required: ['batch', 'movement'],
          },
        },
      },
    },
    apis: [path.join(__dirname, '../routes/**/*.js')],
  }
}

export default configureOpenApiDoc