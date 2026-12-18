function createTransactionController(transactionService) {
  return {
    createTransaction: async (req, res) => {
      const transaction = await transactionService.createTransaction({
        ...req.body,
        userId: req.user.id,
      })
      return res.status(201).json({ transaction })
    },

    createTransactionRecap: async (req, res) => {
      const recap = await transactionService.createTransactionRecap({
        ...req.body,
        transactionId: req.params.transactionId,
        userId: req.user.id,
      })
      return res.status(201).json({ recap })
    },

    listTransactions: async (req, res) => {
      const transactions = await transactionService.listTransactions({
        ...req.query,
        actorRole: req.user.role,
        actorUserId: req.user.id,
      })
      return res.status(200).json({ transactions })
    },

    listTransactionRecaps: async (req, res) => {
      const result = await transactionService.listTransactionRecaps({
        ...req.query,
        actorRole: req.user.role,
        actorUserId: req.user.id,
      })
      return res.status(200).json(result)
    },

    getTransactionRecap: async (req, res) => {
      const recap = await transactionService.getTransactionRecap({
        transactionId: req.params.transactionId,
        actorRole: req.user.role,
        actorUserId: req.user.id,
      })
      return res.status(200).json({ recap })
    },
  }
}

export { createTransactionController }
