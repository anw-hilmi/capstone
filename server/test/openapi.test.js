import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { app } from '../index.js'

test('exposes API endpoints in the OpenAPI document', async (t) => {
  const server = app.listen(0)
  await once(server, 'listening')
  t.after(() => new Promise((resolve) => server.close(resolve)))

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/openapi.json`,
  )
  const specification = await response.json()

  assert.equal(response.status, 200)
  assert.ok(specification.paths['/api/auth/register']?.post)
  assert.ok(specification.paths['/api/auth/register-admin']?.post)
  assert.ok(specification.paths['/api/auth/login']?.post)
  assert.ok(specification.paths['/api/auth/login-admin']?.post)
  assert.ok(specification.paths['/api/auth/forgot-password']?.post)
  assert.ok(specification.paths['/api/auth/refresh']?.post)
  assert.ok(specification.paths['/api/auth/logout']?.post)
  assert.ok(specification.paths['/api/auth/change-password']?.put)
  assert.ok(specification.paths['/api/auth/me']?.get)
  assert.ok(specification.paths['/api/auth/me']?.patch)
  assert.ok(specification.paths['/api/users']?.get)
  assert.ok(specification.paths['/api/users']?.post)
  assert.ok(specification.paths['/api/users/{userId}']?.patch)
  assert.ok(specification.paths['/api/users/{userId}']?.delete)
  assert.ok(specification.paths['/api/transactions']?.post)
  assert.ok(specification.paths['/api/transactions']?.get)
  assert.ok(specification.paths['/api/transactions/recaps']?.get)
  assert.ok(specification.paths['/api/transactions/{transactionId}/recap']?.post)
  assert.ok(specification.paths['/api/transactions/{transactionId}/recap']?.get)
  assert.ok(specification.paths['/api/inventory/products']?.post)
  assert.ok(specification.paths['/api/inventory/items/{inventoryItemId}/restocks']?.post)
  assert.ok(specification.paths['/api/inventory/expiry']?.get)
  assert.ok(specification.paths['/api/inventory/movements']?.get)
  assert.ok(specification.paths['/api/inventory/waste']?.get)
  assert.ok(specification.paths['/api/inventory/waste/{movementId}/restore']?.post)
  assert.ok(specification.paths['/api/inventory/waste/expired']?.delete)
  assert.ok(specification.components.securitySchemes.refreshCookie)

  const { schemas } = specification.components
  assert.equal(
    specification.paths['/api/auth/register'].post.requestBody.content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/RegisterRequest',
  )
  assert.deepEqual(Object.keys(schemas.RegisterRequest.properties), [
    'name',
    'email',
    'password',
  ])
  assert.deepEqual(schemas.RegisterRequest.required, ['email', 'password'])
  assert.equal(schemas.RegisterRequest.properties.name.nullable, true)
  assert.equal(schemas.RegisterRequest.properties.password.minLength, 8)
  assert.equal(schemas.RegisterRequest.properties.password.maxLength, 128)
  assert.deepEqual(schemas.LoginRequest.required, ['email', 'password'])
  assert.deepEqual(schemas.EmailRequest.required, ['email'])
  assert.deepEqual(schemas.ChangeUserPasswordRequest.required, [
    'userId',
    'newPassword',
  ])
  assert.equal(schemas.ChangeUserPasswordRequest.properties.userId.type, 'integer')
  assert.deepEqual(Object.keys(schemas.AuthUser.properties), [
    'id',
    'email',
    'name',
    'role',
    'advancedModeEnabled',
  ])
  assert.deepEqual(schemas.AuthUser.required, [
    'id',
    'email',
    'name',
    'role',
    'advancedModeEnabled',
  ])
  assert.deepEqual(schemas.AuthUser.properties.role.enum, ['admin', 'employee'])
  assert.deepEqual(Object.keys(schemas.AuthSession.properties), [
    'accessToken',
    'tokenType',
    'expiresIn',
    'user',
  ])
  assert.equal(
    schemas.AuthSession.properties.user.$ref,
    '#/components/schemas/AuthUser',
  )
  const createTransaction =
    specification.paths['/api/transactions'].post
  assert.equal(
    createTransaction.requestBody.content['application/json'].schema.$ref,
    '#/components/schemas/CreateTransactionRequestDTO',
  )
  assert.equal(
    createTransaction.responses['201'].content['application/json'].schema.$ref,
    '#/components/schemas/CreateTransactionResponseDTO',
  )
  assert.deepEqual(schemas.CreateTransactionRequestDTO.required, [
    'items',
    'amountPaid',
    'paymentMethod',
  ])
  assert.equal(
    schemas.TransactionDTO.properties.details.items.$ref,
    '#/components/schemas/TransactionDetailDTO',
  )

  const inventoryOperations = [
    [
      specification.paths['/api/inventory/products'].post,
      'CreateProductRequestDTO',
      'ProductResponseDTO',
    ],
    [
      specification.paths['/api/inventory/products/{productId}'].patch,
      'UpdateProductRequestDTO',
      'ProductResponseDTO',
    ],
    [
      specification.paths['/api/inventory/items'].post,
      'CreateInventoryItemRequestDTO',
      'InventoryItemResponseDTO',
    ],
    [
      specification.paths['/api/inventory/items/{inventoryItemId}'].patch,
      'UpdateInventoryItemRequestDTO',
      'InventoryItemResponseDTO',
    ],
    [
      specification.paths['/api/inventory/items/{inventoryItemId}/restocks']
        .post,
      'CreateRestockRequestDTO',
      'RestockResponseDTO',
    ],
    [
      specification.paths['/api/inventory/batches/{batchId}/waste'].post,
      'DiscardStockBatchRequestDTO',
      'StockMovementResponseDTO',
    ],
  ]
  for (const [operation, requestDto, responseDto] of inventoryOperations) {
    const responseStatus = operation.responses['201'] ? '201' : '200'
    assert.equal(
      operation.requestBody.content['application/json'].schema.$ref,
      `#/components/schemas/${requestDto}`,
    )
    assert.equal(
      operation.responses[responseStatus].content['application/json'].schema
        .$ref,
      `#/components/schemas/${responseDto}`,
    )
  }
  assert.equal(
    specification.paths['/api/inventory/products'].get.responses['200'].content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/ProductListResponseDTO',
  )
  assert.equal(
    specification.paths['/api/inventory/items'].get.responses['200'].content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/InventoryItemListResponseDTO',
  )
  assert.equal(
    specification.paths['/api/inventory/expiry'].get.responses['200'].content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/InventoryExpiryReportDTO',
  )
  assert.equal(
    specification.paths['/api/inventory/expiry'].get.responses['409'].content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/ErrorResponse',
  )
  assert.equal(
    specification.paths['/api/inventory/movements'].get.responses['200']
      .content['application/json'].schema.$ref,
    '#/components/schemas/StockMovementListResponseDTO',
  )
  assert.deepEqual(schemas.CreateProductRequestDTO.required, [
    'name',
    'price',
    'recipes',
  ])
  assert.equal(
    schemas.CreateProductRequestDTO.properties.recipes.items.$ref,
    '#/components/schemas/ProductRecipeInputDTO',
  )
  assert.deepEqual(
    {
      minimum: schemas.ProductRecipeInputDTO.properties.quantity.minimum,
      exclusiveMinimum:
        schemas.ProductRecipeInputDTO.properties.quantity.exclusiveMinimum,
    },
    { minimum: 0, exclusiveMinimum: true },
  )
  for (const requestSchema of [
    schemas.CreateRestockRequestDTO,
    schemas.DiscardStockBatchRequestDTO,
  ]) {
    assert.deepEqual(
      {
        minimum: requestSchema.properties.quantity.minimum,
        exclusiveMinimum: requestSchema.properties.quantity.exclusiveMinimum,
      },
      { minimum: 0, exclusiveMinimum: true },
    )
  }
  assert.equal(
    schemas.ProductDTO.properties.recipes.items.$ref,
    '#/components/schemas/ProductRecipeDTO',
  )
  assert.equal(
    schemas.ProductRecipeDTO.properties.inventoryItem.$ref,
    '#/components/schemas/InventoryItemDTO',
  )
  assert.deepEqual(schemas.CreateRestockRequestDTO.required, ['quantity'])
  assert.equal(
    schemas.InventoryBatchDTO.properties.expiresAt.nullable,
    true,
  )
  assert.deepEqual(schemas.InventoryExpiryItemDTO.required, [
    'inventoryItemId',
    'name',
    'unit',
    'expiredStock',
    'usableStock',
    'unknownExpiryStock',
    'notExpiredStock',
    'batches',
  ])
  assert.deepEqual(
    schemas.InventoryExpiryBatchDTO.allOf[1].properties.status.enum,
    ['EXPIRED', 'USABLE', 'NO_EXPIRY'],
  )
  assert.equal(
    schemas.StockMovementDTO.properties.inventoryBatchId.nullable,
    true,
  )

  const createRecap =
    specification.paths['/api/transactions/{transactionId}/recap'].post
  assert.equal(
    createRecap.requestBody.content['application/json'].schema.$ref,
    '#/components/schemas/CreateTransactionRecapRequestDTO',
  )
  assert.equal(
    createRecap.responses['201'].content['application/json'].schema.$ref,
    '#/components/schemas/CreateTransactionRecapResponseDTO',
  )
  assert.deepEqual(schemas.CreateTransactionRecapRequestDTO.required, [
    'actualMoneyInCash',
    'actualMoneyInCashless',
    'totalSales',
    'recordedCashPayment',
    'recordedCashlessPayment',
    'totalCincauSold',
  ])
  assert.equal(
    schemas.CreateTransactionRecapResponseDTO.properties.recap.$ref,
    '#/components/schemas/TransactionRecapDTO',
  )

  const sessionResponses = [
    specification.paths['/api/auth/register'].post.responses['201'],
    specification.paths['/api/auth/login'].post.responses['200'],
    specification.paths['/api/auth/login-admin'].post.responses['200'],
    specification.paths['/api/auth/refresh'].post.responses['200'],
  ]
  for (const response of sessionResponses) {
    assert.equal(
      response.content['application/json'].schema.$ref,
      '#/components/schemas/AuthSession',
    )
  }

  assert.deepEqual(
    specification.paths['/api/auth/forgot-password'].post.responses[
      '202'
    ].content['application/json'].schema,
    { $ref: '#/components/schemas/ForgotPasswordResponse' },
  )
  assert.deepEqual(
    specification.paths['/api/auth/me'].get.responses['200'].content[
      'application/json'
    ].schema.required,
    ['user'],
  )
  assert.equal(
    specification.paths['/api/auth/change-password'].put.requestBody.content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/ChangeUserPasswordRequest',
  )
  assert.equal(
    specification.paths['/api/auth/change-password'].put.responses['404']
      .description,
    'Akun pegawai dengan userId tersebut tidak ditemukan.',
  )
  assert.deepEqual(schemas.CreateProductRequestDTO.properties.size.enum, [
    'SMALL',
    'MEDIUM',
    'LARGE',
  ])
  assert.equal(schemas.ProductDTO.properties.size.nullable, true)
  assert.equal(
    specification.paths['/api/auth/register-admin'].post.responses['201'].content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/AuthSession',
  )
  assert.equal(
    specification.paths['/api/auth/me'].patch.requestBody.content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/UpdateProfileRequest',
  )
  assert.equal(
    specification.paths['/api/users'].get.responses['200'].content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/AdminUserListResponseDTO',
  )
  assert.equal(
    specification.paths['/api/transactions/recaps'].get.responses['200'].content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/TransactionRecapListResponseDTO',
  )
  assert.equal(
    specification.paths['/api/inventory/waste'].get.responses['200'].content[
      'application/json'
    ].schema.$ref,
    '#/components/schemas/WasteListResponseDTO',
  )
  assert.deepEqual(
    specification.paths['/api/auth/change-password'].put.security,
    [{ bearerAuth: [] }],
  )
})
