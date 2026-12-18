function createInventoryController(inventoryService) {
  return {
    listProducts: async (_req, res) => {
      const products = await inventoryService.listProducts();
      return res.status(200).json({ products });
    },

    createProduct: async (req, res) => {
      const product = await inventoryService.createProduct(req.body);
      return res.status(201).json({ product });
    },

    updateProduct: async (req, res) => {
      const product = await inventoryService.updateProduct({
        ...req.body,
        productId: req.params.productId,
      });
      return res.status(200).json({ product });
    },

    listInventoryItems: async (_req, res) => {
      const inventoryItems = await inventoryService.listInventoryItems();
      return res.status(200).json({ inventoryItems });
    },

    createInventoryItem: async (req, res) => {
      const inventoryItem = await inventoryService.createInventoryItem(
        req.body,
      );
      return res.status(201).json({ inventoryItem });
    },

    updateInventoryItem: async (req, res) => {
      const inventoryItem = await inventoryService.updateInventoryItem({
        ...req.body,
        inventoryItemId: req.params.inventoryItemId,
      });
      return res.status(200).json({ inventoryItem });
    },

    restock: async (req, res) => {
      const result = await inventoryService.restock({
        ...req.body,
        inventoryItemId: req.params.inventoryItemId,
        userId: req.user.id,
      });
      return res.status(201).json(result);
    },

    listMovements: async (req, res) => {
      const movements = await inventoryService.listMovements(req.query);
      return res.status(200).json({ movements });
    },

    getExpiryReport: async (_req, res) => {
      const report = await inventoryService.getExpiryReport();
      return res.status(200).json(report);
    },

    discardBatch: async (req, res) => {
      const movement = await inventoryService.discardBatch({
        ...req.body,
        batchId: req.params.batchId,
        userId: req.user.id,
      });
      return res.status(201).json({ movement });
    },

    editBatch: async (req, res) => {
      const result = await inventoryService.editBatch({
        inventoryBatchId: req.params.id,
        newBatch: req.body,
        userId: req.user.id,
      });
      return res.status(200).json(result);
    },

    listWaste: async (req, res) => {
      const waste = await inventoryService.listWaste(req.query);
      return res.status(200).json({ waste });
    },

    restoreWaste: async (req, res) => {
      const result = await inventoryService.restoreWaste({
        ...req.body,
        movementId: req.params.movementId,
        userId: req.user.id,
      });
      return res.status(200).json(result);
    },

    purgeExpiredWaste: async (_req, res) => {
      const result = await inventoryService.purgeExpiredWaste();
      return res.status(200).json(result);
    },
  };
}

export { createInventoryController };
