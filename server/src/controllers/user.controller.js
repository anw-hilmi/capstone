function createUserController(userService) {
  return {
    listUsers: async (req, res) => {
      const users = await userService.listUsers(req.query)
      return res.status(200).json({ users })
    },

    createUser: async (req, res) => {
      const user = await userService.createUser(req.body)
      return res.status(201).json({ user })
    },

    updateUser: async (req, res) => {
      const user = await userService.updateUser({
        ...req.body,
        userId: req.params.userId,
      })
      return res.status(200).json({ user })
    },

    deleteUser: async (req, res) => {
      await userService.deleteUser({
        userId: req.params.userId,
        actorUserId: req.user.id,
      })
      return res.status(204).end()
    },
  }
}

export { createUserController }
